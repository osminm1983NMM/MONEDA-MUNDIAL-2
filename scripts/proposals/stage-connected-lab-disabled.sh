#!/usr/bin/env bash
# Preparation only. No dependency installation, compilation, tests or network.
# Materialize only reviewed mobile files, never server scripts or local secrets.
set -euo pipefail
if [[ $# != 2 || "$1" != --stage-disabled || ! "$2" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: bash $0 --stage-disabled <approved-source-commit>" >&2; exit 64
fi
revision="$2"
baseline=ab27747e04bd94bbe5ce63065baca74603738eca
export GIT_NO_LAZY_FETCH=1
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain)"
git cat-file -e "$baseline^{commit}"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/lab-connected" "$stage/financial-sandbox/mobile"
for file in package.json package-lock.json; do
  git show "$baseline:$file" > "$stage/$file"
done
for file in lab-connected/App.js lab-connected/lab-config.json lab-connected/connection-gate.cjs \
  financial-sandbox/order-status-contract.cjs financial-sandbox/order-status-presentation.cjs \
  financial-sandbox/identity-financial-wire-contract.draft.cjs \
  financial-sandbox/mobile/identity-financial-{async-host,async-screen,presentation,https-client,native-transport}.draft.cjs; do
  git show "$revision:$file" > "$stage/$file"
done
git show "$revision:lab-connected/app.disabled.json" > "$stage/app.json"
printf '%s\n' "export {default} from './lab-connected/App';" > "$stage/App.js"
node - "$stage" <<'NODE'
const fs=require('node:fs'),path=require('node:path');
const dir=process.argv[2], read=p=>JSON.parse(fs.readFileSync(path.join(dir,p),'utf8'));
const c=read('lab-connected/lab-config.json'),a=read('app.json').expo;
if(Object.keys(c).sort().join(',')!=='enabled,origin'||c.enabled!==false||c.origin!==null||
   a.android.package!=='com.monedamundial.labconnected'||a.android.allowBackup!==false||
   !['INTERNET','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','SYSTEM_ALERT_WINDOW'].every(p=>
      a.android.blockedPermissions.includes('android.permission.'+p))||
   a.owner||a.extra?.eas||a.extra?.mwdVariant!=='connected-disabled')
  throw Error('UNSAFE_STAGING_CONFIGURATION');
NODE
printf '%s\n' "$revision" > "$stage/source-commit.txt"
printf '%s\n' "$baseline" > "$stage/dependency-commit.txt"
(cd "$stage" && find . -type f -print0 | sort -z | xargs -0 sha256sum > "$stage/SHA256SUMS.tmp")
# Move the checksum output outside the set of files it describes.
# SHA256SUMS.tmp must not be included in its own manifest.
sed '/  \.\/SHA256SUMS\.tmp$/d' "$stage/SHA256SUMS.tmp" > "$stage/SHA256SUMS"
rm "$stage/SHA256SUMS.tmp"
trap - EXIT
printf 'Staged disabled mobile candidate at %s\n' "$stage"
printf 'No build, network, installation or financial test performed.\n'
