#!/usr/bin/env bash
# Manual-only execution of concurrent quote and corrected confirmation RPC bodies in a disposable cluster.
# Synthetic auth settings stand in for JWT claims: not a real Auth or HTTPS test.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_V6_CONVERSION_CONCURRENCY_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo 'Explicit fixture authorization and trusted local PostgreSQL 17 image ID required.' >&2
  exit 64
fi
image="$2"
test "$(docker image inspect --format '{{.Id}}' "$image")" = "$image"
cd "$(git rev-parse --show-toplevel)"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
chmod 755 "$stage"
while read -r sha name; do
  git cat-file blob "$sha" > "$stage/$name"
  test "$(git hash-object "$stage/$name")" = "$sha"
done <<'MANIFEST'
ff07c195262d816e874252f0035acd131bda0f97 guard.sql
b64643eb112f209b39f571b217fef374b989c4ee financial.sql
12d3e7cb4aef33c6de43d8271dbfe639ba6fdbfb expiry.sql
MANIFEST
# Extract exact two functions from the reviewed proposal, excluding unrelated dependencies.
for rpc in mwd_conversion_quote_demo mwd_conversion_confirm_demo; do
  awk -v rpc="$rpc" 'index($0,"CREATE OR REPLACE FUNCTION public." rpc "(")==1 {copy=1; n++} copy{print} copy && /\$function\$;$/{copy=0; end++} END{if(n!=1 || end!=1 || copy) exit 1}' "$stage/financial.sql" > "$stage/$rpc.sql"
done
chmod 444 "$stage/"*.sql
docker run --rm -i --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 128 --memory 512m --cpus 1 \
  --user postgres --tmpfs /tmp:rw,nosuid,nodev,size=256m,mode=1777 \
  --tmpfs /var/lib/postgresql/data:rw,nosuid,nodev,noexec,size=16m,mode=0700 \
  --mount "type=bind,source=$stage,target=/fixture,readonly" \
  --entrypoint /bin/bash "$image" -s <<'ISOLATED'
set -euo pipefail
unset PGHOST PGHOSTADDR PGPORT PGUSER PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGDATABASE PGOPTIONS
export LC_ALL=C HOME=/tmp PGHOST=/tmp PGPORT=5432 PGUSER=postgres PGDATABASE=mwd_conversion_final_expiry_fixture
export PGCONNECT_TIMEOUT=5 PGOPTIONS='-c statement_timeout=15000 -c lock_timeout=3000'
pg_ctl --version | grep -E 'PostgreSQL\) 17([.]|$)'
initdb -D /tmp/mwd-data -U postgres -A trust --no-locale >/tmp/init.log
pg_ctl -t 30 -D /tmp/mwd-data -l /tmp/server.log -o '-c listen_addresses= -c unix_socket_directories=/tmp -c shared_buffers=32MB' -w start
trap 'pg_ctl -t 30 -D /tmp/mwd-data -m immediate -w stop >/dev/null 2>&1 || true' EXIT
createdb "$PGDATABASE"
sql() { psql -X -v ON_ERROR_STOP=1 "$@"; }
sql <<'SQL'
COMMENT ON DATABASE mwd_conversion_final_expiry_fixture IS 'MWD_DISPOSABLE_CONVERSION_FINAL_EXPIRY_20261203';
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_swap_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('fixture.user_id',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb)$$;
-- Synthetic schema and preseeded accounts; no actual provisioning contract.
CREATE TABLE mwd_swap_private.demo_rates(id text PRIMARY KEY,active boolean NOT NULL,stable_per_coin numeric NOT NULL CHECK(stable_per_coin>0),fee_bps integer NOT NULL CHECK(fee_bps BETWEEN 0 AND 9999));
CREATE TABLE mwd_swap_private.demo_quotes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES auth.users(id),client_request_id uuid NOT NULL,status text NOT NULL DEFAULT 'quoted' CHECK(status IN ('quoted','executed')),from_asset text NOT NULL,to_asset text NOT NULL CHECK(to_asset<>from_asset),amount_in_micro bigint NOT NULL CHECK(amount_in_micro>0),gross_out_micro bigint NOT NULL,amount_out_micro bigint NOT NULL CHECK(amount_out_micro>0),fee_out_micro bigint NOT NULL,stable_per_coin numeric NOT NULL,expires_at timestamptz NOT NULL,executed_at timestamptz,UNIQUE(user_id,client_request_id));
CREATE TABLE mwd_swap_private.demo_conversions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),quote_id uuid UNIQUE NOT NULL REFERENCES mwd_swap_private.demo_quotes(id),user_id uuid NOT NULL REFERENCES auth.users(id),from_asset text NOT NULL,to_asset text NOT NULL,amount_in_micro bigint NOT NULL,amount_out_micro bigint NOT NULL,fee_out_micro bigint NOT NULL,stable_per_coin numeric NOT NULL);
CREATE TABLE mwd_swap_private.demo_pool(asset_code text PRIMARY KEY,balance_micro bigint NOT NULL CHECK(balance_micro>=0));
CREATE TABLE mwd_swap_private.demo_balances(user_id uuid REFERENCES auth.users(id),asset_code text,balance_micro bigint NOT NULL CHECK(balance_micro>=0),updated_at timestamptz,PRIMARY KEY(user_id,asset_code));
CREATE TABLE mwd_swap_private.demo_journal(conversion_id uuid REFERENCES mwd_swap_private.demo_conversions(id),asset_code text,account_type text,delta_micro bigint,PRIMARY KEY(conversion_id,asset_code,account_type));
CREATE FUNCTION mwd_swap_private.ensure_demo_balances(u uuid) RETURNS void LANGUAGE plpgsql AS $$BEGIN IF (SELECT count(*) FROM mwd_swap_private.demo_balances WHERE user_id=u)<>2 THEN RAISE EXCEPTION 'Fixture balances missing'; END IF; END$$;
REVOKE ALL ON SCHEMA auth,mwd_pickup_private,mwd_swap_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA auth,mwd_swap_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION mwd_swap_private.ensure_demo_balances(uuid) FROM PUBLIC,anon,authenticated;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO mwd_swap_private.demo_rates VALUES ('sandbox_v1',true,2,100);
INSERT INTO mwd_swap_private.demo_pool VALUES ('COIN',50000000),('STABLE',50000000);
INSERT INTO mwd_swap_private.demo_balances(user_id,asset_code,balance_micro)
SELECT id,asset,10000000 FROM auth.users CROSS JOIN (VALUES ('COIN'),('STABLE')) a(asset);
SQL
for file in guard mwd_conversion_quote_demo mwd_conversion_confirm_demo; do sql -f "/fixture/$file.sql"; done
sql -c 'REVOKE ALL ON FUNCTION public.mwd_conversion_quote_demo(text,bigint,uuid),public.mwd_conversion_confirm_demo(uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.mwd_conversion_quote_demo(text,bigint,uuid),public.mwd_conversion_confirm_demo(uuid) TO authenticated;'
# Existing reviewed patch verifies exact definition and ACL before changing expiry guard.
sql -f /fixture/expiry.sql
# Independent psql sessions; no HTTP/Auth API or hosted connection.
actor='00000000-0000-4000-8000-000000000001'
auth="SET ROLE authenticated; SET fixture.user_id='$actor'; SET fixture.jwt='{\"role\":\"authenticated\",\"is_anonymous\":false,\"session_id\":\"10000000-0000-4000-8000-000000000001\"}';"
query() { sql -qAt -c "$1"; }
holder_pid=''
waiter_pid=''
cleanup() {
  for pid in "$holder_pid" "$waiter_pid"; do
    if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  done
  pg_ctl -t 30 -D /tmp/mwd-data -m immediate -w stop >/dev/null 2>&1 || true
}
trap cleanup EXIT
wait_true() {
  local stmt="$1"
  for _ in $(seq 1 60); do
    if [[ "$(query "$stmt")" == t ]]; then return 0; fi
    sleep .05
  done
  echo "REJECT: expected lock state not observed" >&2
  return 1
}
start_holder() {
  local stmt="$1"
  PGAPPNAME=mwd_swap_holder sql -qAt -c "BEGIN; $stmt; SELECT pg_sleep(7); COMMIT;" >/tmp/holder.out 2>/tmp/holder.err &
  holder_pid=$!
  wait_true "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='mwd_swap_holder' AND wait_event='PgSleep' AND datname=current_database());"
}
finish_holder() {
  wait "$holder_pid" || { cat /tmp/holder.err >&2; return 1; }
  holder_pid=''
}
new_quote() {
  local req="$1"
  query "$auth SELECT public.mwd_conversion_quote_demo('COIN',1000000,'$req')->>'quoteId';"
}
confirm() {
  local q="$1"
  printf "%s SELECT public.mwd_conversion_confirm_demo('%s');" "$auth" "$q"
}
snapshot() {
  query "SELECT jsonb_build_array(
  (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM mwd_swap_private.demo_quotes t),
  (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM mwd_swap_private.demo_pool t),
  (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM mwd_swap_private.demo_balances t),
  (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM mwd_swap_private.demo_conversions t),
  (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM mwd_swap_private.demo_journal t));"
}
# An already executed, uncommitted conversion must block a second confirmation.
q="$(new_quote '50000000-0000-4000-8000-000000000001')"
[[ "$q" =~ ^[a-f0-9-]{36}$ ]]
start_holder "$auth SELECT public.mwd_conversion_confirm_demo('$q')->>'status';"
if PGAPPNAME=mwd_swap_rival sql -qAt -v VERBOSITY=verbose -c "BEGIN; SET LOCAL lock_timeout='300ms'; $(confirm "$q") COMMIT;" >/tmp/rival.out 2>/tmp/rival.err; then
  echo 'REJECT: competing confirmation unexpectedly succeeded'; exit 1
fi
grep -q '55P03' /tmp/rival.err
echo 'PASS: duplicate confirmation encounters actual lock contention'
finish_holder
grep -Fxq ok /tmp/holder.out
echo 'PASS: first confirmation committed'
before="$(snapshot)"
test "$(query "$auth SELECT public.mwd_conversion_confirm_demo('$q')->>'status';")" = already_processed
test "$(snapshot)" = "$before"
echo 'PASS: committed confirmation replay leaves all five tables unchanged'

expiry_wait() {
  local label="$1" req="$2" lock="$3" q before
  q="$(new_quote "$req")"
  [[ "$q" =~ ^[a-f0-9-]{36}$ ]]
  start_holder "$lock"
  query "UPDATE mwd_swap_private.demo_quotes SET expires_at=clock_timestamp()+interval '4 seconds' WHERE id='$q';" >/dev/null
  before="$(snapshot)"
  PGAPPNAME=mwd_swap_waiter sql -qAt -v VERBOSITY=verbose -c "BEGIN; SET LOCAL lock_timeout='12s'; $(confirm "$q") COMMIT;" >/tmp/waiter.out 2>/tmp/waiter.err &
  waiter_pid=$!
  wait_true "SELECT EXISTS(SELECT 1 FROM pg_stat_activity w JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(w.pid)) WHERE w.application_name='mwd_swap_waiter' AND h.application_name='mwd_swap_holder' AND w.wait_event_type='Lock') AND EXISTS(SELECT 1 FROM mwd_swap_private.demo_quotes WHERE id='$q' AND clock_timestamp()<expires_at);"
  echo "PASS: $label actual lock wait observed before quote expiry"
  finish_holder
  if wait "$waiter_pid"; then
    waiter_pid=''
    echo "REJECT: $label expired conversion succeeded"; exit 1
  fi
  waiter_pid=''
  grep -q '22023' /tmp/waiter.err
  grep -Fq 'Cotización vencida. Solicita otra.' /tmp/waiter.err
  test "$(query "SELECT expires_at<=clock_timestamp() FROM mwd_swap_private.demo_quotes WHERE id='$q';")" = t
  echo "PASS: $label rejects expired conversion after lock release"
  test "$(snapshot)" = "$before"
  echo "PASS: $label rejection preserves all five financial tables"
}
expiry_wait pool '50000000-0000-4000-8000-000000000002' "SELECT asset_code FROM mwd_swap_private.demo_pool WHERE asset_code='COIN' FOR UPDATE;"
expiry_wait wallet '50000000-0000-4000-8000-000000000003' "SELECT asset_code FROM mwd_swap_private.demo_balances WHERE user_id='$actor' AND asset_code='COIN' FOR UPDATE;"

test "$(query "SELECT (SELECT count(*) FROM mwd_swap_private.demo_conversions)=1 AND (SELECT count(*) FROM mwd_swap_private.demo_journal)=4 AND (SELECT count(*) FROM mwd_swap_private.demo_quotes WHERE status='executed')=1 AND NOT EXISTS(SELECT 1 FROM mwd_swap_private.demo_journal GROUP BY conversion_id,asset_code HAVING sum(delta_micro)<>0 OR count(*)<>2) AND NOT EXISTS(SELECT 1 FROM (SELECT asset_code,sum(balance_micro) total FROM (SELECT asset_code,balance_micro FROM mwd_swap_private.demo_balances UNION ALL SELECT asset_code,balance_micro FROM mwd_swap_private.demo_pool) b GROUP BY asset_code) t WHERE total<>70000000) AND (SELECT balance_micro FROM mwd_swap_private.demo_balances WHERE user_id='$actor' AND asset_code='COIN')=9000000 AND (SELECT balance_micro FROM mwd_swap_private.demo_balances WHERE user_id='$actor' AND asset_code='STABLE')=11980000;")" = t
echo 'PASS: one conversion, four balanced journal entries and conserved assets'
echo 'SUMMARY: 10 concurrent conversion assertions; synthetic accounts only.'
ISOLATED
