#!/usr/bin/env bash
# Manual bridge from independently approved full synthetic evidence to the
# existing internal APK build. Does not grant approval, install or distribute.
# Run on disposable VM with trusted tooling; build dependencies require network.
set -euo pipefail
umask 077
if [[ $# != 5 || "$1" != MWD_FULL_EVIDENCE_ANDROID_BUILD_AUTHORIZED ]]; then
  echo 'Usage: script MWD_FULL_EVIDENCE_ANDROID_BUILD_AUTHORIZED reviewed_revision new_output_directory full_evidence_directory independently_approved_full_manifest_sha256' >&2
  exit 64
fi
revision="$2"
approved="$5"
[[ "$revision" =~ ^[0-9a-f]{40}$ && "$approved" =~ ^[0-9a-f]{64}$ ]]
export GIT_NO_LAZY_FETCH=1
root="$(git rev-parse --show-toplevel)"
cd "$root"
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain --untracked-files=all)"
git merge-base --is-ancestor aaa529cc63f7b90bb031eaa2d7b2f9346e4b8b7a "$revision"
builder=scripts/proposals/build-reconcilelab-android.manual.sh
test ! -L "$builder" && test -f "$builder"
test "$(git hash-object "$builder")" = 12ddd38b58179afb56926e406c40d5c4f48c9c99
test "$(git rev-parse "$revision:$builder")" = 12ddd38b58179afb56926e406c40d5c4f48c9c99
evidence="$(realpath -e -- "$4")"
output="$(realpath -m -- "$3")"
case "$evidence/" in "$root/"*) exit 64;; esac
case "$output/" in "$root/"*|"$evidence/"*) exit 64;; esac
test ! -e "$output" && test ! -L "$output"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
# Snapshot fixed members using directory descriptors; verify all transitive
# digests before invoking the builder, then pass only the verified financial copy.
financial_digest="$(python3 -I - "$evidence" "$stage" "$approved" "$revision" <<'PY'
import hashlib, os, re, stat, sys
from pathlib import Path
source, target = map(Path, sys.argv[1:3])
approved, revision = sys.argv[3:5]
FLAGS = os.O_RDONLY | os.O_NOFOLLOW | os.O_DIRECTORY
ANDROID = ('scope.txt','python-version.txt','evidence-parser.log','package-parser.log','offline-ui-parser.log','result.txt')
FINANCIAL = ('scope.txt','javascript.log','accounting.log','result.txt')
TOP = ('scope.txt','android/SHA256SUMS','financial/SHA256SUMS','result.txt')
def require(ok, message):
    if not ok:
        raise SystemExit('REJECT FULL EVIDENCE: '+message)
def digest(data):
    return hashlib.sha256(data).hexdigest()
def read_file(fd, name, limit):
    f = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
    with os.fdopen(f,'rb') as handle:
        before = os.fstat(handle.fileno())
        require(stat.S_ISREG(before.st_mode) and 0 < before.st_size <= limit,'invalid file: '+name)
        data = handle.read(limit+1)
        after = os.fstat(handle.fileno())
        require(len(data)==before.st_size==after.st_size and
                before.st_mtime_ns==after.st_mtime_ns and before.st_ctime_ns==after.st_ctime_ns,
                'changed file: '+name)
        return data
def manifest(data, names):
    result = {}
    for line in data.decode('ascii').splitlines():
        match = re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9./-]+)',line)
        require(match is not None,'malformed manifest')
        sha, name = match.groups()
        require(name in names and name not in result,'unexpected or duplicate entry')
        result[name] = sha
    require(set(result)==set(names),'incomplete manifest')
    return result
root = os.open(source,FLAGS)
try:
    require(set(os.listdir(root))=={'scope.txt','result.txt','SHA256SUMS','android','financial'},'unexpected root entries')
    top_manifest = read_file(root,'SHA256SUMS',8192)
    require(digest(top_manifest)==approved,'manifest not independently approved')
    top = manifest(top_manifest,TOP)
    for name in ('scope.txt','result.txt'):
        data = read_file(root,name,8192)
        require(digest(data)==top[name],'root digest mismatch: '+name)
        (target/name).write_bytes(data)
    (target/'SHA256SUMS').write_bytes(top_manifest)
    for folder,names in (('android',ANDROID),('financial',FINANCIAL)):
        fd = os.open(folder,FLAGS,dir_fd=root)
        try:
            require(set(os.listdir(fd))==set(names)|{'SHA256SUMS'},'unexpected child entries')
            m = read_file(fd,'SHA256SUMS',8192)
            require(digest(m)==top[folder+'/SHA256SUMS'],'child manifest digest mismatch')
            entries = manifest(m,names)
            dest = target/folder
            dest.mkdir()
            (dest/'SHA256SUMS').write_bytes(m)
            for name in names:
                data = read_file(fd,name,16*1024**2)
                require(digest(data)==entries[name],'child file digest mismatch: '+name)
                (dest/name).write_bytes(data)
        finally:
            os.close(fd)
finally:
    os.close(root)
def lines(path):
    return (target/path).read_text(encoding='utf-8').splitlines()
scope = lines('scope.txt')
require(len(scope)==4 and scope[0]=='checkout='+revision and scope[3]=='scope=synthetic_only','wrong full revision or scope')
for value,key in zip(scope[1:3],('node_image','postgres_image')):
    require(re.fullmatch(key+r'=sha256:[0-9a-f]{64}',value) is not None,'invalid image identity')
require(scope[1].split('=',1)[1]!=scope[2].split('=',1)[1],'identical images')
require(lines('android/scope.txt')==['checkout='+revision,'scope=synthetic_android_parsers_only'],'wrong Android scope')
require(lines('financial/scope.txt')==['checkout='+revision,'javascript_source=54e8bfe4953022024da5f2345dfd8714b3200aa4',*scope[1:3]],'wrong financial scope')
require(lines('result.txt')==['PASS: combined synthetic preflight only (53 Python methods, 60 JavaScript tests and isolated accounting rehearsal). No APK, connected server or real-money acceptance.'],'full gate did not pass')
require(lines('android/result.txt')==['PASS: 53 synthetic parser regression methods only. No APK, build, emulator, financial service or hosted validation.'],'Android gate did not pass')
require(lines('financial/result.txt')==['PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified.'],'financial gate did not pass')
for name,count in (('evidence-parser.log',18),('package-parser.log',23),('offline-ui-parser.log',12)):
    log = lines('android/'+name)
    summaries = [line for line in log if re.match(r'^Ran [0-9]+ tests? in ',line)]
    require(len(summaries)==1 and re.fullmatch(r'Ran '+str(count)+r' tests in [0-9]+(?:\.[0-9]+)?s',summaries[0]),'incorrect Android test count')
    require(log and log[-1]=='OK' and log.count('OK')==1,'Android suite not successful')
# The existing builder independently validates financial counters and
# reconciliation completion using this private snapshot and the derived digest.
print(digest((target/'financial/SHA256SUMS').read_bytes()))
PY
)"
[[ "$financial_digest" =~ ^[0-9a-f]{64}$ ]]
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain --untracked-files=all)"
echo 'PASS: full evidence integrity and revision binding. Starting separately authorized internal build.'
bash "$builder" MWD_ANDROID_BUILD_AUTHORIZED "$revision" "$output" "$stage/financial" "$financial_digest"
# Retain the original independently approved full evidence separately; the
# existing strict APK package format contains only its financial submanifest.
printf 'Full evidence manifest SHA-256: %s\n' "$approved"
printf 'Financial evidence manifest SHA-256: %s\n' "$financial_digest"
echo 'INTERNAL ONLY: preserve full evidence and build log for independent review; no APK distribution approval.'
