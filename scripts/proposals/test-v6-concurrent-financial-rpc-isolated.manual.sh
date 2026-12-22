#!/usr/bin/env bash
# Manual-only execution of concurrent proposed transfer, contribution and reservation functions in a disposable cluster.
# Synthetic auth settings stand in for JWT claims: not a real Auth or HTTPS test.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_V6_CONCURRENCY_FIXTURE_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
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
8468ca732cd7082d5299694921f1d050f67365ff base.sql
db6c953fc7778074227892cb2bb7088620a075c7 reserve.sql
ff07c195262d816e874252f0035acd131bda0f97 guard.sql
b64643eb112f209b39f571b217fef374b989c4ee financial.sql
MANIFEST
# Extract exact two functions from the reviewed proposal, excluding unrelated dependencies.
for rpc in mwd_contribute_demo mwd_transfer_demo; do
  awk -v rpc="$rpc" 'index($0,"CREATE OR REPLACE FUNCTION public." rpc "(")==1 {copy=1; n++} copy{print} copy && $0=="$function$;"{copy=0; end++} END{if(n!=1 || end!=1 || copy) exit 1}' "$stage/financial.sql" > "$stage/$rpc.sql"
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
export LC_ALL=C HOME=/tmp PGHOST=/tmp PGPORT=5432 PGUSER=postgres PGDATABASE=mwd_install_fixture
export PGCONNECT_TIMEOUT=5 PGOPTIONS='-c statement_timeout=15000 -c lock_timeout=3000'
pg_ctl --version | grep -E 'PostgreSQL\) 17([.]|$)'
initdb -D /tmp/mwd-data -U postgres -A trust --no-locale >/tmp/init.log
pg_ctl -t 30 -D /tmp/mwd-data -l /tmp/server.log -o '-c listen_addresses= -c unix_socket_directories=/tmp -c shared_buffers=32MB' -w start
trap 'pg_ctl -t 30 -D /tmp/mwd-data -m immediate -w stop >/dev/null 2>&1 || true' EXIT
createdb "$PGDATABASE"
sql() { psql -X -v ON_ERROR_STOP=1 "$@"; }
sql -c 'CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;'
for file in base reserve guard mwd_contribute_demo mwd_transfer_demo; do sql -f "/fixture/$file.sql"; done
sql <<'SQL'
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$SELECT coalesce(nullif(current_setting('fixture.jwt',true),''),'{}')::jsonb$$;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
INSERT INTO public.mwd_wallets(user_id,balance_cents,account_code) VALUES ('00000000-0000-4000-8000-000000000002',10000,'TEST-2');
SELECT mwd_pickup_private.reserve_mwd_demo_v1('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',2500);
-- Explicit grants for this fixture only; do not infer deployed privileges.
REVOKE ALL ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid),public.mwd_contribute_demo(bigint,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid),public.mwd_contribute_demo(bigint,uuid) TO authenticated;
SQL
# Each psql process is a separate connection. The holder has already executed
# its mutation and remains uncommitted when the second connection contends.
actor='00000000-0000-4000-8000-000000000001'
session='10000000-0000-4000-8000-000000000001'
claims='{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}'
auth="SET ROLE authenticated; SET fixture.user_id='$actor'; SET fixture.jwt='$claims';"
query() { sql -qAt -c "$1"; }
holder_pid=''
cleanup() {
  if [[ -n "$holder_pid" ]]; then kill "$holder_pid" 2>/dev/null || true; wait "$holder_pid" 2>/dev/null || true; fi
  pg_ctl -t 30 -D /tmp/mwd-data -m immediate -w stop >/dev/null 2>&1 || true
}
trap cleanup EXIT
hold_and_block() {
  local label="$1" first="$2" rival="$3" expected="$4"
  PGAPPNAME=mwd_holder sql -qAt -c "BEGIN; $first; SELECT pg_sleep(5); COMMIT;" > /tmp/holder.out 2>/tmp/holder.err &
  holder_pid=$!
  local ready=false
  for _ in $(seq 1 60); do
    if [[ "$(query "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='mwd_holder' AND wait_event='PgSleep' AND datname=current_database());")" == t ]]; then ready=true; break; fi
    kill -0 "$holder_pid" 2>/dev/null || { cat /tmp/holder.err; return 1; }
    sleep .05
  done
  test "$ready" = true
  if PGAPPNAME=mwd_rival sql -qAt -v VERBOSITY=verbose -c "BEGIN; SET LOCAL lock_timeout='300ms'; $rival; COMMIT;" >/tmp/rival.out 2>/tmp/rival.err; then
    echo "REJECT: $label rival unexpectedly succeeded"; return 1
  fi
  grep -q '55P03' /tmp/rival.err
  echo "PASS: $label observed real lock contention"
  wait "$holder_pid"
  holder_pid=''
  grep -Fxq "$expected" /tmp/holder.out
  echo "PASS: $label holder committed expected result"
}
deny_after_commit() {
  local label="$1" statement="$2" message="$3"
  if sql -qAt -c "$statement" >/tmp/retry.out 2>/tmp/retry.err; then
    echo "REJECT: $label unexpected success"; return 1
  fi
  grep -Fq "$message" /tmp/retry.err
  echo "PASS: $label rejected after commit"
}
transfer="$auth SELECT public.mwd_transfer_demo('TEST-2',1000,'40000000-0000-4000-8000-000000000001')->>'status';"
hold_and_block transfer-replay "$transfer" "$transfer" ok
test "$(query "$transfer")" = already_processed
echo 'PASS: transfer retry did not debit twice'

reserve="SELECT CASE WHEN mwd_pickup_private.reserve_mwd_demo_v1('$actor','40000000-0000-4000-8000-000000000002',4000) IS NOT NULL THEN 'reserved' END;"
overdraw="$auth SELECT public.mwd_transfer_demo('TEST-2',3000,'40000000-0000-4000-8000-000000000003');"
hold_and_block reserve-vs-transfer "$reserve" "$overdraw" reserved
deny_after_commit reserve-vs-transfer "$overdraw" 'Saldo ficticio disponible insuficiente'

contribute="$auth SELECT public.mwd_contribute_demo(2000,'40000000-0000-4000-8000-000000000004')->>'status';"
rival_contribute="$auth SELECT public.mwd_contribute_demo(2000,'40000000-0000-4000-8000-000000000005')->>'status';"
hold_and_block competing-debits "$contribute" "$rival_contribute" ok
deny_after_commit competing-debits "$rival_contribute" 'Saldo ficticio disponible insuficiente'

test "$(query "SELECT (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-1')=7000 AND (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-2')=11000 AND (SELECT reserved_cents FROM public.mwd_wallets WHERE account_code='TEST-1')=6500 AND (SELECT sum(amount_cents) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id='$actor' AND status='held')=6500 AND (SELECT count(*) FROM public.mwd_operations)=2 AND (SELECT sum(balance_cents) FROM public.mwd_wallets)=18000 AND NOT EXISTS(SELECT 1 FROM public.mwd_operations WHERE request_id IN ('40000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000005'));")" = t
echo 'PASS: final ledger, reserve aggregate and balances reconciled'
echo 'SUMMARY: 10 concurrent financial assertions; synthetic accounts only.'
ISOLATED
