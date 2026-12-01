#!/usr/bin/env bash
# Private operator station only. Never run against a hosted database.
# Accepts a trusted local pg_dump custom-format archive; not a managed physical backup.
# Linux operator station with local Docker socket; do not use untrusted archives.
set -euo pipefail
umask 077
if [[ $# -ne 1 || ! -f "$1" || ! -r "$1" ]]; then
  echo 'Usage: bash scripts/verify-private-demo-backup.sh /private/path/backup.dump' >&2
  exit 2
fi
archive=$1
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
for cmd in docker sha256sum; do command -v "$cmd" >/dev/null || { echo 'Required local tool missing.' >&2; exit 2; }; done
# Refuse remote Docker contexts; no automatic image pull or networked container.
unset DOCKER_CONTEXT DOCKER_HOST DOCKER_TLS_VERIFY DOCKER_CERT_PATH
[[ -S /var/run/docker.sock ]] || { echo 'Local Docker socket required.' >&2; exit 2; }
docker() { command docker --host unix:///var/run/docker.sock "$@"; }
docker image inspect postgres:17 >/dev/null 2>&1 || { echo 'Local PostgreSQL 17 image required.' >&2; exit 2; }
cid=''
cleanup() { if [[ -n "$cid" ]]; then docker rm -f -v "$cid" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cid=$(docker run --pull never --detach --network none --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=mwd_private_restore_check postgres:17)
[[ "$cid" =~ ^[a-f0-9]{64}$ ]] || exit 2
db() { docker exec -i "$cid" psql -X -qAt -U postgres -d mwd_private_restore_check -v ON_ERROR_STOP=1 "$@"; }
for ((i=0;i<40;i++)); do
  if docker exec "$cid" pg_isready -U postgres -d mwd_private_restore_check >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$cid" pg_isready -U postgres -d mwd_private_restore_check >/dev/null 2>&1 || { echo 'Isolated database not ready.' >&2; exit 1; }
digest_before=$(sha256sum < "$archive" | cut -d ' ' -f 1)
# Fail closed: do not suppress owner/ACL restoration; do not use --clean.
# Bootstrap only standard fixture roles. Other missing roles/extensions require
# a compatible isolated restore environment, not relaxed verification.
db -c 'CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;' >/dev/null
if ! docker exec -i "$cid" pg_restore --list < "$archive" >/dev/null 2>&1; then
  echo 'Archive format not supported by this verifier.' >&2; exit 1
fi
if ! docker exec -i "$cid" pg_restore --exit-on-error --single-transaction -U postgres -d mwd_private_restore_check < "$archive" >/dev/null 2>&1; then
  echo 'Restore failed or environment is incompatible. No backup approval.' >&2; exit 1
fi
digest_after=$(sha256sum < "$archive" | cut -d ' ' -f 1)
[[ "$digest_before" == "$digest_after" ]] || { echo 'Archive changed during verification.' >&2; exit 1; }
for file in demo-composed-security-preflight.sql demo-session-install-table-preflight.sql; do
  result=$(db < "$root/scripts/proposals/$file" 2>/dev/null) || { echo 'Catalog verification failed.' >&2; exit 1; }
  expected=25
  [[ "$file" == demo-session-install-table-preflight.sql ]] && expected=6
  [[ $(printf '%s\n' "$result" | wc -l | tr -d ' ') == "$expected" ]] || { echo 'Catalog inventory differs.' >&2; exit 1; }
  if printf '%s\n' "$result" | grep -qv '|t$'; then echo 'Catalog differs from approved baseline.' >&2; exit 1; fi
done
[[ $(db -c "SELECT CASE WHEN count(*)>0 AND count(*) FILTER (WHERE real_payments_enabled IS DISTINCT FROM false)=0 THEN 0 ELSE 1 END FROM mwd_finance_private.demo_fee_routes" 2>/dev/null) == 0 ]] || { echo 'DEMO boundary not verified.' >&2; exit 1; }
printf 'PASS: logical archive restored, 25 RPC references, six table fingerprints, real routes disabled.\n'
printf 'Archive SHA256: %s\n' "$digest_after"
printf 'LIMIT: does not certify managed Auth, storage, extensions, global roles, external configuration, or completeness/freshness of all data. Review separately.\n'
