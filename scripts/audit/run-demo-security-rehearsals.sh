#!/usr/bin/env bash
# Manual differential rehearsal ONLY. Does not create or populate the fixture.
# Requires the owner's explicit authorization and a separately prepared local
# PostgreSQL 17 fixture with the reviewed baseline (including the original RPCs).
set -euo pipefail
if [[ $# -ne 1 || "$1" != "--authorized-disposable-only" ]]; then
  echo 'Explicit authorization and an isolated fixture are required.' >&2
  exit 2
fi
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
unset PGSERVICE PGSERVICEFILE PGOPTIONS PGHOSTADDR PGPASSWORD PGDATABASE
export PGCONNECT_TIMEOUT=5
db=mwd_rls_fixture
socket=/var/run/postgresql
# Pin exactly the reviewed files; fail closed if either is edited.
read_proposal=scripts/proposals/demo-read-session-guard-rehearsal.sql
rls_proposal=scripts/proposals/demo-private-catalog-rls-rehearsal.sql
[[ "$(git hash-object "$read_proposal")" == 7d79779ea2948ae5978f3ec7d88893b63fe271cf ]]
[[ "$(git hash-object "$rls_proposal")" == b3634a9b366288a8fb51a7f1d1ee696e66de4a85 ]]
psql_args=(-X --no-password --host="$socket" --dbname="$db" -v ON_ERROR_STOP=1)
check_fixture() {
  local marker
  marker="$(psql "${psql_args[@]}" -Atc "SELECT CASE WHEN current_database()='mwd_rls_fixture' AND inet_server_addr() IS NULL AND shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')='MWD_DISPOSABLE_RLS_FIXTURE_ONLY' THEN 'approved-local-fixture' ELSE 'reject' END")"
  [[ "$marker" == approved-local-fixture ]]
}
check_fixture
psql "${psql_args[@]}" -f "$read_proposal"
check_fixture
psql "${psql_args[@]}" -f "$rls_proposal"
echo 'Rollback-only proposal scripts completed. Behavioral and app-path tests remain separate.'
