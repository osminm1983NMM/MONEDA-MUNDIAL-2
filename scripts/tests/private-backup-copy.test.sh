#!/usr/bin/env bash
# Synthetic files only. No real backups, credentials, network, or database.
set -euo pipefail
umask 077
script=$(cd -- "$(dirname -- "$0")/.." && pwd)/verify-private-backup-copy.sh
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
printf 'synthetic archive\n' > original.dump.gpg
cp original.dump.gpg 'equal copy.dump.gpg'
printf 'different\n' > different.dump.gpg
: > empty.dump.gpg
cp original.dump.gpg wrong.txt
ln -s original.dump.gpg symlink.dump.gpg
ln original.dump.gpg hardlink.dump.gpg
check() {
  local label=$1 expected=$2 message=$3 actual=0
  shift 3
  # This test creates only disposable synthetic files. Never use these overrides for private archives.
  env -u CODESPACES -u GITHUB_ACTIONS bash "$script" "$@" > result.txt 2>&1 || actual=$?
  [[ "$actual" == "$expected" ]] || { echo "FAIL: $label: exit $actual"; exit 1; }
  grep -Fq -- "$message" result.txt || { echo "FAIL: $label: missing diagnostic"; exit 1; }
  if [[ "$expected" != 0 ]]; then ! grep -q '^PASS:' result.txt || exit 1; fi
  if [[ "$expected" == 0 ]]; then
    grep -Fq 'independent custody not established' result.txt
    grep -Fq 'LIMIT: byte equality does not verify encryption' result.txt
  fi
  echo "PASS: $label"
}
bash -n "$script"
check equal 0 'byte-for-byte identical' original.dump.gpg 'equal copy.dump.gpg'
check different 1 'archive copies differ' original.dump.gpg different.dump.gpg
check empty 2 'expected two readable' original.dump.gpg empty.dump.gpg
check missing 2 'expected two readable' original.dump.gpg missing.dump.gpg
check same 1 'same file' original.dump.gpg original.dump.gpg
check hardlink 1 'same file' original.dump.gpg hardlink.dump.gpg
check symlink 2 'expected two readable' original.dump.gpg symlink.dump.gpg
check extension 2 'expected two readable' original.dump.gpg wrong.txt
check argument-count 2 'Usage:' original.dump.gpg

# Cloud detection must block before touching any archive.
for flag in CODESPACES GITHUB_ACTIONS; do
  rc=0
  env -u CODESPACES -u GITHUB_ACTIONS "$flag=true" bash "$script" original.dump.gpg 'equal copy.dump.gpg' > result.txt 2>&1 || rc=$?
  [[ "$rc" == 3 ]]
  grep -Fq 'prohibited in detected cloud' result.txt
  ! grep -q '^PASS:' result.txt
done
# Mock cmp only inside this synthetic fixture to simulate a concurrent modification.
mkdir fake-bin
cat > fake-bin/cmp <<'MOCK'
#!/usr/bin/env bash
printf 'changed during comparison\n' >> "${@: -1}"
exit 0
MOCK
chmod 700 fake-bin/cmp
rc=0
env -u CODESPACES -u GITHUB_ACTIONS PATH="$work/fake-bin:$PATH" bash "$script" original.dump.gpg 'equal copy.dump.gpg' > result.txt 2>&1 || rc=$?
[[ "$rc" == 1 ]]
grep -Fq 'archive identity or metadata changed' result.txt
! grep -q '^PASS:' result.txt
echo 'PASS: cloud and concurrent modification synthetic controls'
