#!/usr/bin/env bash
# Isolated PATH and fake binaries: never connect to any database.
set -euo pipefail
script=${1:-$(cd "$(dirname "$0")/.." && pwd)/preflight-demo-recovery.sh}
runner=$(command -v bash)
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
mkdir "$fixture/bin"
for tool in psql pg_dump pg_restore docker supabase gpg node; do
  printf '%s\n' '#!/bin/bash' '[[ $# == 1 && $1 == --version ]] || exit 99' 'printf "%s (PostgreSQL) %s\n" "${0##*/}" "${FIXTURE_MAJOR:-17}.2"' > "$fixture/bin/$tool"
  chmod 700 "$fixture/bin/$tool"
done
check() {
  local name=$1 expected=$2 phrase=$3 major=$4 cloud=$5 actions=$6
  shift 6
  local output status=0
  output=$(PATH="$fixture/bin" FIXTURE_MAJOR="$major" CODESPACES="$cloud" GITHUB_ACTIONS="$actions" "$runner" "$script" "$@" 2>&1) || status=$?
  if [[ $status != "$expected" || $output != *"$phrase"* ]]; then
    printf 'FAIL %s (exit %s)\n%s\n' "$name" "$status" "$output" >&2
    exit 1
  fi
  printf 'PASS %s\n' "$name"
}
printf '%s\n' '#!/bin/bash' '[[ $# == 4 && $1 == -I && $2 == -S && $3 == -c ]] || exit 99' 'exit "${FIXTURE_PYTHON_STATUS:-0}"' > "$fixture/bin/python3"
chmod 700 "$fixture/bin/python3"
check compatible 0 'TOOLS PRESENT' 17 false false 17
check mismatch 1 'BLOCKED' 18 false false 17
check invalid 2 'Usage:' 17 false false wrong
check codespaces 3 'CLOUD:' 17 true false 17
check actions 3 'CLOUD:' 17 false true 17
check python-compatible 0 'python3: compatible (3.9+)' 17 false false 17
FIXTURE_PYTHON_STATUS=1 check python-incompatible 1 'python3: incompatible' 17 false false 17
mv "$fixture/bin/python3" "$fixture/python3"
check python-missing 1 'python3: MISSING' 17 false false 17
mv "$fixture/python3" "$fixture/bin/python3"
rm "$fixture/bin/pg_dump"
check missing 1 'pg_dump: MISSING' 17 false false 17
printf '%s\n' '#!/bin/bash' 'printf "%s\n" "unknown version"' > "$fixture/bin/pg_dump"
chmod 700 "$fixture/bin/pg_dump"
check unknown 1 'pg_dump: VERSION UNKNOWN' 17 false false 17
