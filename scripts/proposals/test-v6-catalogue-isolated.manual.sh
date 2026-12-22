#!/usr/bin/env bash
# Manual-only synthetic catalogue self-test. No application RPC execution.
# Run only with separate authorization and trusted local PostgreSQL 17 image.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_V6_CATALOGUE_FIXTURE_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo 'Explicit fixture authorization and local PostgreSQL 17 image ID required.' >&2
  exit 64
fi
image="$2"
test "$(docker image inspect --format '{{.Id}}' "$image")" = "$image"
root="$(git rev-parse --show-toplevel)"
cd "$root"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
chmod 755 "$stage"
git cat-file blob 5dd8261a9a0325aebf5a371813b93a73666984b3 > "$stage/gate.sql"
test "$(git hash-object "$stage/gate.sql")" = 5dd8261a9a0325aebf5a371813b93a73666984b3
chmod 444 "$stage/gate.sql"
docker run --rm -i --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 128 --memory 512m --cpus 1 \
  --user postgres --tmpfs /tmp:rw,nosuid,nodev,size=256m,mode=1777 \
  --tmpfs /var/lib/postgresql/data:rw,nosuid,nodev,noexec,size=16m,mode=0700 \
  --mount "type=bind,source=$stage,target=/fixture,readonly" \
  --entrypoint /bin/bash "$image" -s <<'ISOLATED'
set -euo pipefail
unset PGHOST PGHOSTADDR PGPORT PGUSER PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGDATABASE PGOPTIONS
export LC_ALL=C HOME=/tmp PGHOST=/tmp PGPORT=5432 PGUSER=postgres PGDATABASE=mwd_catalogue_fixture
export PGCONNECT_TIMEOUT=5 PGOPTIONS='-c statement_timeout=15000 -c lock_timeout=3000'
pg_ctl --version | grep -E 'PostgreSQL\) 17([.]|$)'
initdb -D /tmp/mwd-data -U postgres -A trust --no-locale >/tmp/init.log
pg_ctl -t 30 -D /tmp/mwd-data -l /tmp/server.log -o '-c listen_addresses= -c unix_socket_directories=/tmp -c shared_buffers=32MB' -w start
trap 'pg_ctl -t 30 -D /tmp/mwd-data -m immediate -w stop >/dev/null 2>&1 || true' EXIT
createdb "$PGDATABASE"
sql() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
check() {
  local name="$1" expected="$2"
  sql -At -F '|' -f /fixture/gate.sql > /tmp/gate.log
  if ! awk -F '|' -v n="$name" -v e="$expected" \
    '$1==n && ($2==e || $3==e) {found++} END {exit !(found==1)}' /tmp/gate.log; then
    echo "REJECT: $name expected $expected"; cat /tmp/gate.log; exit 1
  fi
  printf 'PASS: %s -> %s\n' "$name" "$expected"
}
sql <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE TABLE public.mwd_wallets(user_id uuid, balance_cents bigint);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_read ON public.mwd_wallets FOR SELECT TO authenticated USING(false);
GRANT SELECT ON public.mwd_wallets TO authenticated;
CREATE FUNCTION public.mwd_transfer_demo(p_recipient_code text,p_amount_cents bigint,p_request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$SELECT '{}'::jsonb$$;
REVOKE ALL ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) TO authenticated;
CREATE FUNCTION public.mwd_operation_status_demo(p_request_id uuid)
RETURNS jsonb LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
REVOKE ALL ON FUNCTION public.mwd_operation_status_demo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mwd_operation_status_demo(uuid) TO authenticated;
SQL
check mwd_transfer_demo CATALOGUE_PASS_ONLY
check mwd_operation_status_demo REVIEW_INPUT_TYPES
check mwd_contribute_demo BLOCK_MISSING
check mwd_history_receipts_v2_demo OPTIONAL_ABSENT
check mwd_wallets CATALOGUE_PASS_ONLY
check mwd_operations BLOCK_TABLE_MISSING
sql -c 'GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) TO PUBLIC'
check mwd_transfer_demo BLOCK_PUBLIC_OR_ANON_EXECUTE
sql -c 'REVOKE EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) TO anon'
check mwd_transfer_demo BLOCK_PUBLIC_OR_ANON_EXECUTE
sql -c 'REVOKE EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) FROM anon,authenticated'
check mwd_transfer_demo BLOCK_AUTH_EXECUTE_MISSING
sql -c 'GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,bigint,uuid) TO authenticated; ALTER FUNCTION public.mwd_transfer_demo(text,bigint,uuid) RESET search_path'
check mwd_transfer_demo BLOCK_DEFINER_PATH_REVIEW
sql -c 'DROP FUNCTION public.mwd_transfer_demo(text,bigint,uuid)'
sql <<'SQL'
CREATE FUNCTION public.mwd_transfer_demo(p_recipient_code text,p_amount_cents integer,p_request_id uuid)
RETURNS jsonb LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
REVOKE ALL ON FUNCTION public.mwd_transfer_demo(text,integer,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mwd_transfer_demo(text,integer,uuid) TO authenticated;
SQL
check mwd_transfer_demo BLOCK_INPUT_TYPES
sql <<'SQL'
CREATE FUNCTION public.mwd_transfer_demo(p_recipient_code text,p_amount_cents bigint,p_request_id uuid)
RETURNS jsonb LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
SQL
# Overload yields two rows; check both independently, not the single-row helper.
sql -At -F '|' -f /fixture/gate.sql >/tmp/gate.log
test "$(awk -F '|' '$1=="mwd_transfer_demo" && $3=="BLOCK_OVERLOAD_REVIEW" {n++} END {print n+0}' /tmp/gate.log)" = 2
echo 'PASS: ambiguous overload blocked (both definitions)'
sql -c 'ALTER TABLE public.mwd_wallets DISABLE ROW LEVEL SECURITY'
check mwd_wallets BLOCK_RLS_DISABLED
sql -c 'ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY; DROP POLICY fixture_read ON public.mwd_wallets'
check mwd_wallets BLOCK_NO_APPLICABLE_READ_POLICY
sql -c 'CREATE POLICY fixture_read ON public.mwd_wallets FOR SELECT TO authenticated USING(false); GRANT UPDATE(balance_cents) ON public.mwd_wallets TO authenticated'
check mwd_wallets BLOCK_DIRECT_FINANCIAL_WRITE
sql -c 'REVOKE UPDATE(balance_cents) ON public.mwd_wallets FROM authenticated; GRANT SELECT(balance_cents) ON public.mwd_wallets TO anon'
check mwd_wallets BLOCK_ANON_ACCESS
sql -c 'REVOKE SELECT(balance_cents) ON public.mwd_wallets FROM anon'
sql <<'SQL'
CREATE FUNCTION public.mwd_history_receipts_v2_demo() RETURNS jsonb LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
REVOKE ALL ON FUNCTION public.mwd_history_receipts_v2_demo() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mwd_history_receipts_v2_demo() TO authenticated;
SQL
check mwd_history_receipts_v2_demo BLOCK_OPTIONAL_ENDPOINT_EXPOSED
check mwd_wallets CATALOGUE_PASS_ONLY
echo 'PASS: 18 synthetic catalogue assertions. No financial RPC invoked; no hosted server checked.'
ISOLATED
