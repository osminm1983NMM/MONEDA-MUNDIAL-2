#!/usr/bin/env bash
# Manual-only execution of two actual proposed RPC bodies in a disposable cluster.
# Synthetic auth settings stand in for JWT claims: not a real Auth or HTTPS test.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_V6_RPC_FIXTURE_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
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
SET ROLE anon;
DO $$BEGIN
 BEGIN PERFORM public.mwd_transfer_demo('TEST-2',1000,'30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: anonymous execute denied';
END$$;
RESET ROLE;
SET ROLE authenticated;
DO $$BEGIN
 BEGIN PERFORM public.mwd_transfer_demo('TEST-2',1000,'30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: missing session denied';
END$$;
RESET ROLE;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$
DECLARE a jsonb; b jsonb; id uuid:='30000000-0000-4000-8000-000000000001'; cid uuid:='30000000-0000-4000-8000-000000000002';
BEGIN
 a:=public.mwd_transfer_demo('TEST-2',1000,id);
 IF a->>'status' IS DISTINCT FROM 'ok' OR a->>'operation_id' IS NULL OR (a->>'balance_cents')::bigint IS DISTINCT FROM 9000 THEN RAISE EXCEPTION 'transfer result mismatch'; END IF;
 RAISE NOTICE 'PASS: transfer applied';
 b:=public.mwd_transfer_demo('TEST-2',1000,id);
 IF b->>'status' IS DISTINCT FROM 'already_processed' OR b->>'operation_id' IS DISTINCT FROM a->>'operation_id' OR (b->>'balance_cents')::bigint IS DISTINCT FROM 9000 THEN RAISE EXCEPTION 'transfer replay mismatch'; END IF;
 RAISE NOTICE 'PASS: identical transfer replay';
 BEGIN PERFORM public.mwd_transfer_demo('TEST-2',1001,id); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Identificador ya usado para otra operacion' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: conflicting transfer rejected';
 BEGIN PERFORM public.mwd_contribute_demo(1000,id); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Identificador ya usado para otra operacion' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: cross-kind request reuse rejected';
 BEGIN PERFORM public.mwd_transfer_demo('TEST-2',6501,'30000000-0000-4000-8000-000000000003'); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Saldo ficticio disponible insuficiente' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: held funds protected';
 a:=public.mwd_contribute_demo(500,cid);
 IF a->>'status' IS DISTINCT FROM 'ok' OR a->>'operation_id' IS NULL OR (a->>'balance_cents')::bigint IS DISTINCT FROM 8500 THEN RAISE EXCEPTION 'contribution result mismatch'; END IF;
 RAISE NOTICE 'PASS: contribution applied';
 b:=public.mwd_contribute_demo(500,cid);
 IF b->>'status' IS DISTINCT FROM 'already_processed' OR b->>'operation_id' IS DISTINCT FROM a->>'operation_id' OR (b->>'balance_cents')::bigint IS DISTINCT FROM 8500 THEN RAISE EXCEPTION 'contribution replay mismatch'; END IF;
 RAISE NOTICE 'PASS: identical contribution replay';
 BEGIN PERFORM public.mwd_contribute_demo(501,cid); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Identificador ya usado para otra operacion' THEN RAISE; END IF; END;
 RAISE NOTICE 'PASS: conflicting contribution rejected';
END$$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$BEGIN
 BEGIN PERFORM public.mwd_transfer_demo('TEST-2',1000,'30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: revoked session cannot replay';
END$$;
RESET ROLE;
DO $$BEGIN
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-1') IS DISTINCT FROM 8500
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-2') IS DISTINCT FROM 11000
 OR (SELECT reserved_cents FROM public.mwd_wallets WHERE account_code='TEST-1') IS DISTINCT FROM 2500
 OR (SELECT count(*) FROM public.mwd_operations)<>2
 OR (SELECT sum(balance_cents) FROM public.mwd_wallets) IS DISTINCT FROM 19500
 THEN RAISE EXCEPTION 'final accounting invariant failed'; END IF;
 RAISE NOTICE 'PASS: final balances and ledger invariants';
END$$;
SQL
echo 'PASS: 12 proposed RPC fixture assertions completed. Synthetic auth only; no hosted API or real funds.'
ISOLATED
