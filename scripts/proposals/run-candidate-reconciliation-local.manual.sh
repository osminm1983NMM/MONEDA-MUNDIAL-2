#!/usr/bin/env bash
# Manual only. Prepare an isolated PostgreSQL 17 reconciliation rehearsal.
# Never run without explicit authorization for this rehearsal.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_RECONCILIATION_REHEARSAL_AUTHORIZED || ! "$2" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo 'Explicit authorization and the ID of a trusted local official PostgreSQL 17 image are required.' >&2
  exit 64
fi
image="$(docker image inspect --format '{{.Id}}' "$2")"
test "$image" = "$2"
printf 'Pinned local image: %s\n' "$image"
root="$(git rev-parse --show-toplevel)"
cd "$root"
export GIT_NO_LAZY_FETCH=1
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
chmod 755 "$stage"
# Materialize only reviewed synthetic SQL blobs; no project configuration or credentials.
while read -r sha name; do
  git cat-file blob "$sha" > "$stage/$name"
  test "$(git hash-object "$stage/$name")" = "$sha"
  chmod 444 "$stage/$name"
done <<'MANIFEST'
c700402611b8a0d69a50e5eafc110cbbb3eb6767 fixture.sql
e12e08575a3d1902d08d658956e6f5ed2fa651c6 reconcile.sql
596ebe8286c70978b7be01d2df015028e9e68211 replay.sql
f88f41b329d9a314cfbb1060af9e32c1bd258fdf duplicate.sql
MANIFEST
docker run --rm --pull=never --network none --read-only \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 128 --memory 512m --cpus 1 \
  --user postgres --tmpfs /tmp:rw,nosuid,nodev,size=256m,mode=1777 \
  --tmpfs /var/lib/postgresql/data:rw,nosuid,nodev,noexec,size=16m,mode=0700 \
  --mount "type=bind,source=$stage,target=/fixture,readonly" \
  --entrypoint /bin/sh "$image" -ec '
    unset PGHOST PGHOSTADDR PGPORT PGUSER PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGDATABASE PGOPTIONS
    export LC_ALL=C HOME=/tmp PGHOST=/tmp PGPORT=5432 PGUSER=postgres
    export PGDATABASE=mwd_candidate_contract_fixture
    export PGCONNECT_TIMEOUT=5
    export PGOPTIONS="-c mwd.disposable_fixture=candidate-contract-20261220 -c statement_timeout=15000 -c lock_timeout=3000"
    pg_ctl --version | grep -E "PostgreSQL\) 17([.]|$)"
    initdb -D /tmp/mwd-data -U postgres -A trust --no-locale >/tmp/init.log
    pg_ctl -t 30 -D /tmp/mwd-data -l /tmp/server.log -o "-c listen_addresses= -c unix_socket_directories=/tmp -c shared_buffers=32MB" -w start
    trap "pg_ctl -t 30 -D /tmp/mwd-data -m immediate -w stop >/dev/null 2>&1 || true" EXIT
    createdb "$PGDATABASE"
    psql -X -v ON_ERROR_STOP=1 -f /fixture/fixture.sql
    psql -X -v ON_ERROR_STOP=1 -f /fixture/reconcile.sql > /tmp/baseline.log
    cat /tmp/baseline.log
    grep -Fq "Synthetic row invariants passed." /tmp/baseline.log
    test "$(grep -o "\"result\": \"PASS\"" /tmp/baseline.log | wc -l | tr -d " ")" = 12
    psql -X -v ON_ERROR_STOP=1 -f /fixture/replay.sql > /tmp/replay-baseline.log
    cat /tmp/replay-baseline.log
    grep -Fq "Synthetic transfer accounting replay passed." /tmp/replay-baseline.log
    psql -X -v ON_ERROR_STOP=1 -f /fixture/duplicate.sql > /tmp/duplicate.log
    cat /tmp/duplicate.log
    grep -Fq "Synthetic duplicate-key constraints rejected both insertions;" /tmp/duplicate.log
    # Negative control: change ONLY synthetic reserved cents within this disposable cluster.
    test "$(psql -X -Atq -v ON_ERROR_STOP=1 -c "UPDATE public.mwd_wallets SET reserved_cents=2499 WHERE user_id=\$\$00000000-0000-4000-8000-000000000001\$\$ AND reserved_cents=2500 RETURNING user_id")" = "00000000-0000-4000-8000-000000000001"
    set +e
    psql -X -v ON_ERROR_STOP=1 -f /fixture/reconcile.sql >/tmp/negative.log 2>&1
    rc=$?
    set -e
    cat /tmp/negative.log
    test "$rc" = 3
    grep -Fq "RESERVATION_RECONCILIATION_NOT_READY" /tmp/negative.log
    grep -Fq "REVIEW_REQUIRED" /tmp/negative.log
    test "$(grep -o "\"result\": \"REVIEW_REQUIRED\"" /tmp/negative.log | wc -l | tr -d " ")" = 1
    test "$(grep -o "\"result\": \"PASS\"" /tmp/negative.log | wc -l | tr -d " ")" = 11
    grep -Eq "\"issues\": 1, \"result\": \"REVIEW_REQUIRED\", \"control\": \"wallet_held_reconciliation\"" /tmp/negative.log
    test "$(psql -X -Atq -v ON_ERROR_STOP=1 -c "UPDATE public.mwd_wallets SET reserved_cents=2500 WHERE user_id=\$\$00000000-0000-4000-8000-000000000001\$\$ AND reserved_cents=2499 RETURNING user_id")" = "00000000-0000-4000-8000-000000000001"
    psql -X -v ON_ERROR_STOP=1 -f /fixture/reconcile.sql >/tmp/restored.log
    cat /tmp/restored.log
    grep -Fq "Synthetic row invariants passed." /tmp/restored.log
    test "$(grep -o "\"result\": \"PASS\"" /tmp/restored.log | wc -l | tr -d " ")" = 12
    psql -X -v ON_ERROR_STOP=1 -f /fixture/replay.sql > /tmp/replay-restored.log
    cat /tmp/replay-restored.log
    grep -Fq "Synthetic transfer accounting replay passed." /tmp/replay-restored.log
    printf "%s\n" "Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested."
  '
