#!/usr/bin/env bash
# Manual-only execution of quote and corrected confirmation RPC bodies in a disposable cluster.
# Synthetic auth settings stand in for JWT claims: not a real Auth or HTTPS test.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_V6_CONVERSION_FIXTURE_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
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
sql <<'SQL'
SET ROLE anon;
DO $$BEGIN
 BEGIN PERFORM public.mwd_conversion_quote_demo('COIN',1000000,gen_random_uuid()); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: anonymous quote denied';
END$$;
RESET ROLE;
SET ROLE authenticated;
DO $$BEGIN
 BEGIN PERFORM public.mwd_conversion_quote_demo('COIN',1000000,gen_random_uuid()); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: missing session denied';
END$$;
RESET ROLE;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$
DECLARE q jsonb; r jsonb; c jsonb; id uuid; request uuid:='30000000-0000-4000-8000-000000000001';
BEGIN
 q:=public.mwd_conversion_quote_demo('COIN',1000000,request);
 id:=(q->>'quoteId')::uuid;
 IF id IS NULL OR q->>'status' IS DISTINCT FROM 'quoted' OR q->>'toAsset' IS DISTINCT FROM 'STABLE'
 OR (q->>'grossOutMicro')::bigint IS DISTINCT FROM 2000000 OR (q->>'feeOutMicro')::bigint IS DISTINCT FROM 20000
 OR (q->>'amountOutMicro')::bigint IS DISTINCT FROM 1980000 OR q->>'realPaymentsEnabled' IS DISTINCT FROM 'false'
 OR q->>'priceIsReal' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'quote mismatch'; END IF;
 RAISE NOTICE 'PASS: exact forward quote and simulated fee';
 r:=public.mwd_conversion_quote_demo('COIN',1000000,request);
 IF r IS DISTINCT FROM q THEN RAISE EXCEPTION 'quote replay mismatch'; END IF;
 RAISE NOTICE 'PASS: quote replay identical';
 BEGIN PERFORM public.mwd_conversion_quote_demo('COIN',2000000,request); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 RAISE NOTICE 'PASS: conflicting quote denied';
 c:=public.mwd_conversion_confirm_demo(id);
 IF c->>'status' IS DISTINCT FROM 'ok' OR c->>'conversionId' IS NULL OR c->>'realPaymentsEnabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'confirmation mismatch'; END IF;
 RAISE NOTICE 'PASS: forward conversion confirmed';
 r:=public.mwd_conversion_confirm_demo(id);
 IF r->>'status' IS DISTINCT FROM 'already_processed' OR r->>'conversionId' IS DISTINCT FROM c->>'conversionId' THEN RAISE EXCEPTION 'confirmation replay mismatch'; END IF;
 RAISE NOTICE 'PASS: confirmation replay identical';
 q:=public.mwd_conversion_quote_demo('STABLE',1000000,'30000000-0000-4000-8000-000000000002');
 IF q->>'toAsset' IS DISTINCT FROM 'COIN' OR (q->>'grossOutMicro')::bigint IS DISTINCT FROM 500000 OR (q->>'feeOutMicro')::bigint IS DISTINCT FROM 5000 OR (q->>'amountOutMicro')::bigint IS DISTINCT FROM 495000 THEN RAISE EXCEPTION 'reverse quote mismatch'; END IF;
 c:=public.mwd_conversion_confirm_demo((q->>'quoteId')::uuid);
 IF c->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'reverse confirm mismatch'; END IF;
 RAISE NOTICE 'PASS: reverse quote and conversion';
 q:=public.mwd_conversion_quote_demo('COIN',1000000000,'30000000-0000-4000-8000-000000000003');
 BEGIN PERFORM public.mwd_conversion_confirm_demo((q->>'quoteId')::uuid); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'Saldo de prueba insuficiente' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: insufficient user balance rejected';
END$$;
RESET ROLE;
UPDATE mwd_swap_private.demo_quotes SET expires_at=clock_timestamp()-interval '1 second' WHERE client_request_id='30000000-0000-4000-8000-000000000003';
SELECT set_config('fixture.expired_quote',(SELECT id::text FROM mwd_swap_private.demo_quotes WHERE client_request_id='30000000-0000-4000-8000-000000000003'),false);
SET ROLE authenticated;
DO $$BEGIN
 BEGIN PERFORM public.mwd_conversion_confirm_demo(current_setting('fixture.expired_quote')::uuid); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'Cotización vencida. Solicita otra.' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: expired quote rejected';
END$$;
RESET ROLE;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
SET ROLE authenticated;
DO $$BEGIN
 BEGIN PERFORM public.mwd_conversion_confirm_demo(current_setting('fixture.expired_quote')::uuid); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'Cotización no disponible' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: foreign quote rejected';
END$$;
RESET ROLE;
DO $$BEGIN
 IF (SELECT count(*) FROM mwd_swap_private.demo_conversions)<>2 OR (SELECT count(*) FROM mwd_swap_private.demo_journal)<>8
 OR EXISTS(SELECT 1 FROM mwd_swap_private.demo_journal GROUP BY conversion_id,asset_code HAVING sum(delta_micro)<>0 OR count(*)<>2)
 OR EXISTS(SELECT 1 FROM (SELECT asset_code,sum(balance_micro) total FROM (SELECT asset_code,balance_micro FROM mwd_swap_private.demo_balances UNION ALL SELECT asset_code,balance_micro FROM mwd_swap_private.demo_pool) b GROUP BY asset_code) t WHERE total<>70000000)
 OR (SELECT balance_micro FROM mwd_swap_private.demo_balances WHERE user_id='00000000-0000-4000-8000-000000000001' AND asset_code='COIN') IS DISTINCT FROM 9495000
 OR (SELECT balance_micro FROM mwd_swap_private.demo_balances WHERE user_id='00000000-0000-4000-8000-000000000001' AND asset_code='STABLE') IS DISTINCT FROM 10980000
 THEN RAISE EXCEPTION 'conversion conservation failed'; END IF;
 RAISE NOTICE 'PASS: final journal and per-asset conservation';
END$$;
SQL
echo 'PASS: 12 conversion assertions completed. Synthetic quotes, balances and sessions only.'
ISOLATED
