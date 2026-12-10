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
unset PGSERVICE PGSERVICEFILE PGOPTIONS PGHOSTADDR PGPASSWORD PGDATABASE PGHOST PGPORT PGUSER
umask 077
export PGCONNECT_TIMEOUT=5
db=mwd_rls_fixture
# Only a private socket from the disposable-cluster launcher is accepted.
socket="${MWD_FIXTURE_SOCKET:-}"
[[ "$socket" =~ ^/tmp/mwd-security\.[a-zA-Z0-9]+/socket$ ]]
[[ -d "$socket" && -O "$socket" && ! -L "$socket" ]]
[[ -O "${socket%/socket}" && ! -L "${socket%/socket}" ]]
[[ "$(stat -c '%a' "${socket%/socket}")" == 700 ]]
# Pin exactly the reviewed files; fail closed if either is edited.
read_proposal=scripts/proposals/demo-read-session-guard-rehearsal.sql
rls_proposal=scripts/proposals/demo-private-catalog-rls-rehearsal.sql
direct_proposal=scripts/proposals/demo-direct-table-session-rls-rehearsal.sql
[[ "$(git hash-object "$read_proposal")" == 7d79779ea2948ae5978f3ec7d88893b63fe271cf ]]
[[ "$(git hash-object "$rls_proposal")" == b3634a9b366288a8fb51a7f1d1ee696e66de4a85 ]]
[[ "$(git hash-object "$direct_proposal")" == 0ce3ea969c26e72f203b045da6e4fc7453e75813 ]]
psql_args=(-X --no-password --host="$socket" --port=5432 --username=postgres --dbname="$db" -v ON_ERROR_STOP=1)
check_fixture() {
  local marker
  marker="$(psql "${psql_args[@]}" -Atc "SELECT CASE WHEN current_database()='mwd_rls_fixture' AND inet_server_addr() IS NULL AND shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')='MWD_DISPOSABLE_RLS_FIXTURE_ONLY' THEN 'approved-local-fixture' ELSE 'reject' END")"
  [[ "$marker" == approved-local-fixture ]]
}
# Combine reviewed proposals in ONE transaction, so their interactions are visible.
# Only strip their exact, sole outer transaction markers. No deployment path.
tmp="$(mktemp)"
trap 'rm -f -- "$tmp"' EXIT
printf '%s\n' 'BEGIN;' > "$tmp"
for proposal in "$read_proposal" "$rls_proposal" "$direct_proposal"; do
  [[ "$(grep -Fxc 'BEGIN;' "$proposal")" == 1 ]]
  [[ "$(grep -Fxc 'ROLLBACK;' "$proposal")" == 1 ]]
  [[ "$(tail -n 1 "$proposal")" == 'ROLLBACK;' ]]
  sed -e '/^BEGIN;$/d' -e '/^ROLLBACK;$/d' "$proposal" >> "$tmp"
done
cat >> "$tmp" <<'SQL'
DO $integrated$
BEGIN
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public'
 AND policyname='mwd_live_session_required' AND permissive='RESTRICTIVE'
 AND tablename IN ('mwd_wallets','mwd_operations','mwd_admin_roles','mwd_profiles','mwd_merchants','mwd_payment_requests'))<>6
 THEN RAISE EXCEPTION 'Missing integrated session policies'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE c.relrowsecurity AND (n.nspname,c.relname) IN
 (('mwd_core','countries'),('mwd_core','country_currencies'),('mwd_core','currencies'),('mwd_core','payment_corridors'),('mwd_planning','requirements')))<>5
 THEN RAISE EXCEPTION 'Missing catalog RLS'; END IF;
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('mwd_history_demo','mwd_quote_international_demo','mwd_world_countries_demo')
 AND p.prosrc LIKE '%has_live_reservation_session_v1%')<>3
 THEN RAISE EXCEPTION 'Missing RPC session guards'; END IF;
 IF has_schema_privilege('authenticated','mwd_pickup_private','USAGE')
 OR has_function_privilege('anon','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE')
 OR NOT has_function_privilege('authenticated','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected helper access'; END IF;
END
$integrated$;
SQL
# The reviewed synthetic behavior fragment is inserted before final rollback.
behavior=scripts/tests/demo-integrated-session-behavior.sql
[[ "$(git hash-object "$behavior")" == 22dd6306685be14dd42fc29cbc2ba5ea29638ae9 ]]
cat "$behavior" >> "$tmp"
writes=scripts/tests/demo-integrated-write-behavior.sql
[[ "$(git hash-object "$writes")" == ac18c4d4fe1c73c956cf114d21c2aaefabc7be9e ]]
cat "$writes" >> "$tmp"
states=scripts/tests/demo-integrated-account-state-behavior.sql
[[ "$(git hash-object "$states")" == 8ad071b386bf6c6b7cc8e767a532eb04865e94a1 ]]
cat "$states" >> "$tmp"
printf '%s\n' 'ROLLBACK;' >> "$tmp"
check_fixture
psql "${psql_args[@]}" -f "$tmp"
check_fixture
# Confirm rollback of the proposed structural changes.
restored="$(psql "${psql_args[@]}" -Atc "SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM public.mwd_merchants) AND NOT EXISTS (SELECT 1 FROM public.mwd_payment_requests) AND (SELECT count(*) FROM public.mwd_profiles WHERE (user_id='00000000-0000-4000-8000-000000000001' AND display_name='Synthetic A') OR (user_id='00000000-0000-4000-8000-000000000002' AND display_name='Synthetic B'))=2 AND EXISTS (SELECT 1 FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001' AND user_id='00000000-0000-4000-8000-000000000001' AND not_after IS NULL) AND EXISTS (SELECT 1 FROM auth.users WHERE id='00000000-0000-4000-8000-000000000001' AND NOT is_anonymous AND deleted_at IS NULL AND banned_until IS NULL) AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='mwd_live_session_required') AND NOT has_function_privilege('authenticated','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') AND NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relrowsecurity AND (n.nspname,c.relname) IN (('mwd_core','countries'),('mwd_core','country_currencies'),('mwd_core','currencies'),('mwd_core','payment_corridors'),('mwd_planning','requirements'))) AND md5(pg_get_functiondef('public.mwd_history_demo()'::regprocedure))='ffebc25f4a31ce7153b84a8bbbf14796' AND md5(pg_get_functiondef('public.mwd_quote_international_demo(text,bigint,text)'::regprocedure))='10ca7a495ebbb3fe54c44f1c9b7f0b88' AND md5(pg_get_functiondef('public.mwd_world_countries_demo()'::regprocedure))='9bd1d9b0b5ff5a3ba094346dc1d26049' THEN 'restored' ELSE 'reject' END")"
[[ "$restored" == restored ]]
echo 'Integrated structural, session, write and account-state checks completed; rollback confirmed. Hosted and Android acceptance remain separate.'
