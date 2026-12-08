#!/usr/bin/env bash
# Private operator station only. Compares encrypted copies; never decrypts or uploads.
set -euo pipefail
if [[ $# -ne 2 ]]; then
  echo 'Usage: bash verify-private-backup-copy.sh ORIGINAL.dump.gpg COPY.dump.gpg' >&2
  exit 2
fi
if [[ ${CODESPACES:-} == true || ${GITHUB_ACTIONS:-} == true ]]; then
  echo 'FAIL: private backup comparison prohibited in detected cloud environment.' >&2
  exit 3
fi
# Detect replacement, size changes, and metadata changes during comparison.
# Linux/WSL stat includes subsecond timestamps; this is not a malicious-writer lock.
snapshot() {
  stat -c '%d:%i:%s:%y:%z' -- "$1" 2>/dev/null
}
for file in "$@"; do
  if [[ "$file" != *.dump.gpg || ! -f "$file" || -L "$file" || ! -r "$file" || ! -s "$file" ]]; then
    echo 'FAIL: expected two readable, nonempty encrypted archive files (not symlinks).' >&2
    exit 2
  fi
done
if [[ "$1" -ef "$2" ]]; then
  echo 'FAIL: both paths identify the same file.' >&2
  exit 1
fi
if ! before_first=$(snapshot "$1") || ! before_second=$(snapshot "$2"); then
  echo 'FAIL: unable to establish archive identity.' >&2
  exit 1
fi
if cmp -s -- "$1" "$2"; then
  if [[ -L "$1" || -L "$2" ]] || ! after_first=$(snapshot "$1") || ! after_second=$(snapshot "$2") || [[ "$before_first" != "$after_first" || "$before_second" != "$after_second" ]]; then
    echo 'FAIL: archive identity or metadata changed during comparison.' >&2
    exit 1
  fi
  echo 'PASS: the two archive files are byte-for-byte identical.'
else
  rc=$?
  if [[ "$rc" -eq 1 ]]; then echo 'FAIL: archive copies differ.' >&2;
  else echo 'FAIL: unable to compare archive copies.' >&2; fi
  exit 1
fi
if first=${after_first%%:*} && second=${after_second%%:*} && [[ "$first" =~ ^[0-9]+$ && "$second" =~ ^[0-9]+$ ]]; then
  if [[ "$first" == "$second" ]]; then
    echo 'PENDING: both files are on the same filesystem; independent custody not established.'
  else
    echo 'PENDING: filesystems differ; operator must verify separate physical media or independent private storage.'
  fi
else
  echo 'PENDING: filesystem identity unavailable; verify independent custody manually.'
fi
echo 'LIMIT: byte equality does not verify encryption, decryption, archive completeness or restoration.'
