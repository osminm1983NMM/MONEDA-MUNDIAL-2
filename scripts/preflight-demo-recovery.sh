#!/usr/bin/env bash
# Diagnostic only: no database connection, restore, installation or file upload.
# Run with: bash scripts/preflight-demo-recovery.sh SOURCE_POSTGRES_MAJOR
set -euo pipefail
if [[ $# -ne 1 || ! ${1:-} =~ ^[1-9][0-9]?$ ]]; then
  printf '%s\n' 'Usage: bash scripts/preflight-demo-recovery.sh SOURCE_POSTGRES_MAJOR' >&2
  exit 2
fi
if [[ ${CODESPACES:-} == true || ${GITHUB_ACTIONS:-} == true ]]; then
  printf '%s\n' 'CLOUD: synthetic work only. Do not upload private backup files, keys or connection credentials.'
  exit 3
fi
source_major=$1
missing=0
incompatible=0
for tool in psql pg_dump pg_restore; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    printf '%s: MISSING\n' "$tool"
    missing=1
    continue
  fi
  # Only --version, no database connection. Do not print raw command output.
  if version=$(LC_ALL=C "$tool" --version 2>/dev/null) &&
     [[ $version =~ \(PostgreSQL\)[[:space:]]+([0-9]+)(\.|[[:space:]]|$) ]]; then
    major=${BASH_REMATCH[1]}
    printf '%s: PostgreSQL major %s\n' "$tool" "$major"
    # Conservative recovery policy: require matching major across all clients.
    if [[ $major != "$source_major" ]]; then incompatible=1; fi
  else
    printf '%s: VERSION UNKNOWN\n' "$tool"
    incompatible=1
  fi
done
for tool in docker supabase gpg node; do
  if command -v "$tool" >/dev/null 2>&1; then
    printf '%s: PRESENT (not runtime-verified)\n' "$tool"
  else
    printf '%s: MISSING\n' "$tool"
    missing=1
  fi
done
# The supplemental capture uses str.removeprefix (Python 3.9+).
if ! command -v python3 >/dev/null 2>&1; then
  printf '%s\n' 'python3: MISSING'
  missing=1
elif LC_ALL=C python3 -I -S -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' >/dev/null 2>&1; then
  printf '%s\n' 'python3: compatible (3.9+)'
else
  printf '%s\n' 'python3: incompatible or unavailable (requires 3.9+)'
  incompatible=1
fi
if ((missing || incompatible)); then
  printf '%s\n' 'BLOCKED: required tools missing or incompatible.'
  exit 1
fi
printf '%s\n' 'TOOLS PRESENT: not approval for private recovery. Independently confirm private host, source and destination identity, server/extension compatibility, storage and authorization.'
