#!/usr/bin/env bash
# Explicitly authorized local synthetic rehearsal only. Never connects to Supabase.
set -euo pipefail
if [[ $# -ne 1 || "$1" != --authorized-disposable-only ]]; then
  echo 'Explicit authorization required; no cluster started.' >&2
  exit 2
fi
[[ "$(id -u)" != 0 ]] || { echo 'Run as an ordinary OS user, never root.' >&2; exit 2; }
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
fixture=scripts/tests/demo-integrated-session-fixture.sql
runner=scripts/audit/run-demo-security-rehearsals.sh
[[ "$(git hash-object "$fixture")" == 866690089b8710584f5a3b8045c5cd02be8c021b ]]
[[ "$(git hash-object "$runner")" == 80ec42ff602cdb95a5af484c5509816ad5795e15 ]]
# Require local PostgreSQL server binaries, not just the client.
bindir=/usr/lib/postgresql/17/bin
for binary in initdb pg_ctl postgres psql; do
  [[ -x "$bindir/$binary" ]] || { echo 'PostgreSQL 17 server binaries required.' >&2; exit 2; }
done
export PATH="$bindir:$PATH"
# Clear all libpq variables to prevent accidental external connections.
while IFS= read -r variable; do unset "$variable"; done < <(compgen -A variable PG || true)
unset MWD_FIXTURE_SOCKET
export PGCONNECT_TIMEOUT=5
umask 077
work="$(mktemp -d /tmp/mwd-security.XXXXXXXX)"
data="$work/data"
socket="$work/socket"
mkdir -m 700 "$socket"
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -f "$data/postmaster.pid" ]]; then
    if ! "$bindir/pg_ctl" -D "$data" -w -t 20 stop -m fast >/dev/null 2>&1; then
      echo "Could not stop isolated cluster; retained $work for manual cleanup." >&2
      exit 1
    fi
  fi
  rm -rf -- "$work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
"$bindir/initdb" -D "$data" --username=postgres --auth-local=trust --auth-host=reject --no-locale --encoding=UTF8 >/dev/null
# No TCP listener, no published ports, no use of the host PostgreSQL cluster.
"$bindir/pg_ctl" -D "$data" -l "$work/postgres.log" -w -t 20 \
  -o "-c listen_addresses='' -c unix_socket_directories='$socket' -c unix_socket_permissions=0700 -p 5432" start >/dev/null
args=(-X --no-password --host="$socket" --port=5432 --username=postgres -v ON_ERROR_STOP=1)
"$bindir/psql" "${args[@]}" --dbname=postgres <<'SQL'
CREATE ROLE anon NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE DATABASE mwd_rls_fixture;
COMMENT ON DATABASE mwd_rls_fixture IS 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY';
SQL
"$bindir/psql" "${args[@]}" --dbname=mwd_rls_fixture -f "$fixture"
MWD_FIXTURE_SOCKET="$socket" bash "$runner" --authorized-disposable-only
echo 'Synthetic rehearsal completed; temporary cluster cleanup follows.'
