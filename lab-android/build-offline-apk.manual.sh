#!/usr/bin/env bash
# Explicit manual build only. Never run against the installed DEMO project.
# Requires Node 22, JDK 17, Android SDK/Gradle dependencies and both git cuts
# locally available. Dependency downloads may require internet; the resulting
# application uses local invented fixtures, not a financial backend.
set -euo pipefail
umask 077
[[ $# == 2 && "$1" == "--build-offline-lab-apk" ]] || {
  echo 'Usage: bash lab-android/build-offline-apk.manual.sh --build-offline-lab-apk /absolute/output-directory' >&2
  exit 2
}
repo="$(git rev-parse --show-toplevel)"
source=765248e04cf6f9a05df2a36b71d364caac10f183
deps=ab27747e04bd94bbe5ce63065baca74603738eca
[[ "$2" = /* && -d "$2" ]] || { echo 'Existing absolute output directory required' >&2; exit 2; }
output="$(cd "$2" && pwd -P)"
[[ "$output/" != "$repo/"* ]] || { echo 'Output must be outside the repository' >&2; exit 2; }
for file in Moneda-Mundial-LAB-offline.apk Moneda-Mundial-LAB-offline.sha256 Moneda-Mundial-LAB-offline-build.txt; do
  [[ ! -e "$output/$file" && ! -L "$output/$file" ]] || { echo 'Refusing to overwrite output' >&2; exit 2; }
done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || { echo 'Node 22 required' >&2; exit 2; }
java -version
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -n "$sdk" && -d "$sdk/build-tools" ]] || { echo 'Android SDK build-tools required' >&2; exit 2; }
git -C "$repo" cat-file -e "$source^{commit}"
git -C "$repo" cat-file -e "$deps^{commit}"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
copy_at(){
  local ref="$1" file="$2"
  mkdir -p "$stage/$(dirname "$file")"
  git -C "$repo" show "$ref:$file" > "$stage/$file"
}
copy_at "$deps" package.json
copy_at "$deps" package-lock.json
copy_at "$source" lab-android/App.js
for f in order-status-contract order-status-presentation identity-financial-wire-contract.draft; do
  copy_at "$source" "financial-sandbox/$f.cjs"
done
for f in async-host async-screen presentation; do
  copy_at "$source" "financial-sandbox/mobile/identity-financial-$f.draft.cjs"
done
printf '%s\n' "export {default} from './lab-android/App';" > "$stage/App.js"
printf '%s\n' '{"expo":{"name":"Moneda Mundial LAB Offline","slug":"moneda-mundial-lab-offline","version":"2.0.0","android":{"package":"com.monedamundial.laboffline"}}}' > "$stage/app.json"
cd "$stage"
export CI=1
npm ci --ignore-scripts --no-audit --no-fund
# Expo CLI 54's local template resolver expects tar 7's writable stream API.
# Keep the locked tar 8.0.2 security version; adapt only the local bundled
# template resolver in this disposable directory. Do not patch app source.
node <<'MWD_TAR8'
const fs=require('node:fs');
const path=require('node:path');
const cli=path.resolve('node_modules/expo/node_modules/@expo/cli');
if(require(path.join(cli,'package.json')).version!=='54.0.28'||
   require('./node_modules/tar/package.json').version!=='8.0.2')
 throw Error('Unexpected locked toolchain; review compatibility patch');
const target=path.join(cli,'build/src/prebuild/resolveLocalTemplate.js');
const original=fs.readFileSync(target,'utf8');
if(!original.includes('extractNpmTarballAsync')||!original.includes('expo/template.tgz'))
 throw Error('Unexpected Expo template resolver');
fs.writeFileSync(target,`'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {extract}=require('tar');
const {createEntryResolver}=require('../utils/createFileTransform');
exports.resolveLocalTemplateAsync=async function({templateDirectory,projectRoot,exp}){
 const archive=path.join(projectRoot,'node_modules','expo','template.tgz');
 await fs.mkdir(templateDirectory,{recursive:true});
 if((await fs.readdir(templateDirectory)).length)throw Error('Nonempty template directory');
 await extract({file:archive,cwd:templateDirectory,strip:1,strict:true,
   filter:(_name,entry)=>{
     if(!['File','Directory'].includes(entry.type))throw Error('Unexpected template entry type');
     return true;
   }});
 // Preserve Expo's own path renaming semantics after safe extraction.
 const rename=createEntryResolver(exp.name);
 async function walk(dir,rel=''){
   for(const item of await fs.readdir(dir,{withFileTypes:true})){
     if(!item.isDirectory()&&!item.isFile())throw Error('Unexpected extracted entry');
     const oldRel=rel?rel+'/'+item.name:item.name;
     const oldPath=path.join(dir,item.name);
     if(item.isDirectory())await walk(oldPath,oldRel);
     const entry={path:oldRel,type:item.isDirectory()?'Directory':'File'};
     rename(entry);
     const next=path.basename(entry.path);
     if(!next||next==='.'||next==='..')throw Error('Invalid template rename');
     if(next!==item.name){
       const dest=path.join(dir,next);
       try{await fs.lstat(dest);throw Error('Template rename collision');}
       catch(e){if(e.code!=='ENOENT')throw e;}
       await fs.rename(oldPath,dest);
     }
   }
 }
 await walk(templateDirectory);
 return crypto.createHash('md5').update(await fs.readFile(archive)).digest('hex');
};
`);
console.log('Applied local Expo template extraction adapter for locked tar 8.0.2');
MWD_TAR8
./node_modules/.bin/expo prebuild --platform android --no-install
test -f android/gradlew
# Release packaging bundles JS without depending on a Metro development server.
# Use the generated rehearsal signing configuration only; no store credentials.
# Retry only confirmed rate limiting from the original Maven/Gradle repositories.
# Keep existing dependency caches and verification; never switch to an
# untrusted mirror, skip TLS checks or change dependency versions.
# Use Google's documented HTTPS Maven Central mirror only in this rehearsal.
# Preserve Google Android and Gradle Plugin Portal repositories, and all
# dependency versions. Never use this init file for the installed DEMO.
mirror_init="$stage/maven-central-mirror.init.gradle"
cat > "$mirror_init" <<'MWD_MAVEN'
import org.gradle.api.artifacts.repositories.MavenArtifactRepository
def mirror = 'https://maven-central.storage-download.googleapis.com/maven2/'
def redirectCentral = { repos ->
    repos.withType(MavenArtifactRepository).configureEach { repo ->
        if (repo.url != null && repo.url.scheme == 'https' &&
            repo.url.host in ['repo.maven.apache.org', 'repo1.maven.org'] &&
            repo.url.path in ['/maven2', '/maven2/']) {
            repo.setUrl(mirror)
        }
    }
}
gradle.beforeSettings { settings ->
    // Adding one explicit repository removes Gradle's implicit plugin
    // portal. Preserve the complete plugin resolution chain explicitly.
    // The previous Gson-only filter excluded Kotlin, Guava and JavaPoet.
    settings.pluginManagement.repositories {
        maven {
            name = 'GoogleCentralMirror'
            url = uri(mirror)
        }
        google()
        gradlePluginPortal()
    }
    redirectCentral(settings.pluginManagement.repositories)
    redirectCentral(settings.dependencyResolutionManagement.repositories)
}
gradle.beforeProject { project ->
    redirectCentral(project.buildscript.repositories)
    redirectCentral(project.repositories)
}
MWD_MAVEN
gradle_log="$stage/gradle-build.log"
for attempt in 1 2 3; do
  if (cd android && bash gradlew --no-daemon --init-script "$mirror_init" :app:assembleRelease) > "$gradle_log" 2>&1; then
    cat "$gradle_log"
    break
  fi
  cat "$gradle_log"
  if [[ "$attempt" == 3 ]] || ! grep -Eq 'Received status code 429|HTTP 429|429 Too Many Requests' "$gradle_log"; then
    echo "Native build failed; not retrying non-rate-limit errors or exhausted attempts." >&2
    exit 1
  fi
  delay=$((attempt * 30))
  echo "Dependency repository rate limited; retry $((attempt+1))/3 after backoff."
  sleep "$delay"
done
apk="$stage/android/app/build/outputs/apk/release/app-release.apk"
test -s "$apk"
tools="$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)"
test -x "$tools/aapt"
test -x "$tools/apksigner"
"$tools/apksigner" verify --verbose "$apk"
actual="$("$tools/aapt" dump badging "$apk" | awk -F "'" '/^package: name=/{print $2}')"
[[ "$actual" == com.monedamundial.laboffline ]] || { echo 'Unexpected APK identifier' >&2; exit 1; }
# Exclusive destination creation; do not install, publish or upload.
( set -o noclobber; cat "$apk" > "$output/Moneda-Mundial-LAB-offline.apk" )
(cd "$output" && set -o noclobber && sha256sum Moneda-Mundial-LAB-offline.apk > Moneda-Mundial-LAB-offline.sha256)
( set -o noclobber
  printf 'source=%s\ndependencies=%s\npackage=%s\nmode=offline synthetic UI rehearsal\n' "$source" "$deps" "$actual" > "$output/Moneda-Mundial-LAB-offline-build.txt"
)
echo 'Standalone rehearsal APK built and signature/package checked. No installation performed.'
