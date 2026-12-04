#!/usr/bin/env bash
# Read-only environment diagnosis. No installation, network, files, or database.
# Native runtime is experimental; this never authorizes private recovery.
set -euo pipefail
if (( $# != 0 )); then
  printf '%s\n' 'Usage: bash scripts/preflight-demo-native-lab.sh' >&2
  exit 2
fi
if [[ ${CODESPACES:-} == true || ${GITHUB_ACTIONS:-} == true ]]; then
  printf '%s\n' 'CLOUD: synthetic work only; no private data or credentials.'
  exit 3
fi
os=$(uname -s 2>/dev/null || printf unknown)
arch=$(uname -m 2>/dev/null || printf unknown)
case "$arch" in
  aarch64|arm64) cpu=arm64 ;;
  x86_64|amd64) cpu=amd64 ;;
  *) cpu=unsupported ;;
esac
printf 'CPU: %s\n' "$cpu"
case "$os" in Linux|Darwin) printf 'Kernel: %s\n' "$os" ;; *) printf '%s\n' 'Kernel: unsupported';; esac
android=0
if [[ -n ${ANDROID_ROOT:-} || -n ${ANDROID_DATA:-} || ${PREFIX:-} == */com.termux/* ]] || command -v getprop >/dev/null 2>&1; then
  android=1
fi
if (( android )); then
  printf '%s\n' 'Android indicators: detected; native Supabase support unverified.'
else
  printf '%s\n' 'Android indicators: not detected; this does not certify platform or isolation.'
fi
if [[ "$os" == Linux ]]; then
  libc=$(LC_ALL=C getconf GNU_LIBC_VERSION 2>/dev/null || true)
  if [[ "$libc" =~ ^glibc[[:space:]]+([0-9]+)\.([0-9]+)$ ]]; then
    major=${BASH_REMATCH[1]}
    minor=${BASH_REMATCH[2]}
    if (( 10#$major > 2 || (10#$major == 2 && 10#$minor >= 35) )); then
      printf '%s\n' 'glibc: meets documented minimum 2.35'
    else
      printf '%s\n' 'glibc: below documented minimum'
    fi
  else
    printf '%s\n' 'glibc: unavailable or unknown'
  fi
fi
for tool in supabase psql pg_dump pg_restore gpg node python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    printf '%s: MISSING\n' "$tool"
    continue
  fi
  case "$tool" in
    psql|pg_dump|pg_restore)
      version=$(LC_ALL=C "$tool" --version 2>/dev/null || true)
      if [[ "$version" =~ \(PostgreSQL\)[[:space:]]+([0-9]+)(\.|[[:space:]]|$) ]]; then
        if [[ ${BASH_REMATCH[1]} == 17 ]]; then
          printf '%s: PostgreSQL 17\n' "$tool"
        else
          printf '%s: major mismatch (requires 17)\n' "$tool"
        fi
      else
        printf '%s: VERSION UNKNOWN\n' "$tool"
      fi ;;
    *) printf '%s: PRESENT (not runtime-verified)\n' "$tool" ;;
  esac
done
printf '%s\n' 'SYNTHETIC DIAGNOSIS ONLY: no private restore authorization. Verify host, exact versions, extensions, storage, services and network isolation separately.'
exit 4
