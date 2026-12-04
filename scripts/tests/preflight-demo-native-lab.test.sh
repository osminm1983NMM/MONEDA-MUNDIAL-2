#!/usr/bin/env bash
# Synthetic command fixtures only; no network or database connections.
set -euo pipefail
script=$(cd "$(dirname "$0")/.." && pwd)/preflight-demo-native-lab.sh
bash_bin=$(command -v bash)
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
cat > "$fixture/uname" <<'MOCK'
#!/bin/sh
case "$1" in -s) echo Linux;; -m) echo aarch64;; *) exit 1;; esac
MOCK
cat > "$fixture/getconf" <<'MOCK'
#!/bin/sh
printf '%s\n' "${MOCK_LIBC-glibc 2.35}"
MOCK
cat > "$fixture/psql" <<'MOCK'
#!/bin/sh
[ "$1" = '--version' ] || exit 99
printf '%s\n' "${MOCK_PG-psql (PostgreSQL) 17.11}"
MOCK
cp "$fixture/psql" "$fixture/pg_dump"
cp "$fixture/psql" "$fixture/pg_restore"
for t in supabase gpg node python3; do
  printf '%s\n' '#!/bin/sh' 'exit 99' > "$fixture/$t"
done
chmod +x "$fixture"/*
count=0
check() {
  local expected_code=$1 expected=$2 result code=0
  shift 2
  result=$(env -i PATH="$fixture" "$@" "$bash_bin" "$script") || code=$?
  [[ "$code" == "$expected_code" && "$result" == *"$expected"* ]] || {
    printf 'FAIL: expected code=%s and %s; got %s\n%s\n' "$expected_code" "$expected" "$code" "$result" >&2
    exit 1
  }
  count=$((count+1))
}
check 4 'CPU: arm64'
check 4 'Android indicators: detected' ANDROID_ROOT=/system
check 4 'glibc: below documented minimum' MOCK_LIBC='glibc 2.34'
check 4 'glibc: unavailable or unknown' MOCK_LIBC=unknown
check 4 'major mismatch (requires 17)' MOCK_PG='psql (PostgreSQL) 18.2'
check 4 'VERSION UNKNOWN' MOCK_PG=unknown
rm "$fixture/supabase"
check 4 'supabase: MISSING'
check 3 'CLOUD: synthetic work only' CODESPACES=true
check 3 'CLOUD: synthetic work only' GITHUB_ACTIONS=true
code=0
result=$(env -i PATH="$fixture" "$bash_bin" "$script" extra 2>&1) || code=$?
[[ "$code" == 2 && "$result" == *'Usage:'* ]]
count=$((count+1))
# Additional positive check: even a compatible libc cannot authorize recovery.
check 4 'glibc: meets documented minimum 2.35'
check 4 'SYNTHETIC DIAGNOSIS ONLY: no private restore authorization.'
printf 'PASS: %s synthetic diagnostic scenarios\n' "$count"
