#!/usr/bin/env bash
# Prepared, NOT executed. Synthetic database only. No credentials from hosted DEMO.
set -euo pipefail
if [[ $# != 1 || "$1" != --authorize-disposable-rehearsal ]]; then
  echo 'Explicit authorization for this isolated rehearsal is required.' >&2
  exit 2
fi
root="$(git rev-parse --show-toplevel)"
cd "$root"
if [[ -n "$(git status --porcelain)" ]]; then
  echo 'Clean checkout required.' >&2; exit 2
fi
test "$(git hash-object 'scripts/tests/demo-session-remaining-three-fixture.sql')" = '4b9432beebeeb317b0683b7ef733e15ccd1d1759'
test "$(git hash-object 'scripts/tests/demo-session-remaining-three-behavior.sql')" = 'e11dca555cb78bbd9cb0395fe41e15cb90c27f52'
test "$(git hash-object 'scripts/proposals/demo-session-remaining-three-rehearsal.sql')" = '554b83dc67e1765306c22bb4d927b79020277c9f'
test "$(git hash-object 'scripts/proposals/demo-reservation-session-guard.sql')" = 'ff07c195262d816e874252f0035acd131bda0f97'
# Use a fresh, unexposed container and no external network. Never accept a connection URL.
# Image must already exist locally. No implicit pull.
image_id="$(docker image inspect postgres:17 --format '{{.Id}}')"
[[ "$image_id" =~ ^sha256:[a-f0-9]{64}$ ]]
printf 'source=%s\nimage=%s\n' "$(git rev-parse HEAD)" "$image_id"
name="$(docker run --pull=never --detach --network none --env POSTGRES_PASSWORD=fixture-only --env POSTGRES_DB=mwd_joint_session_differential_fixture "$image_id")"
[[ "$name" =~ ^[a-f0-9]{64}$ ]]
trap 'docker rm -fv "$name" >/dev/null' EXIT
db=mwd_joint_session_differential_fixture
for ((i=0;i<60;i++)); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d "$db"; then break; fi
  sleep 1
done
docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d "$db"
docker exec "$name" psql -X -U postgres -d "$db" -v ON_ERROR_STOP=1 -c "COMMENT ON DATABASE mwd_joint_session_differential_fixture IS 'MWD_DISPOSABLE_JOINT_SESSION_DIFFERENTIAL_20261210';"
# Copy exactly four verified SQL files, not repository, backups, environment or credentials.
# TCP readiness inside the network-isolated container excludes the temporary
# socket-only server used during image initialization. Cleanup removes volumes.
docker exec "$name" mkdir -p /tmp/mwd/scripts/tests /tmp/mwd/scripts/proposals
docker cp 'scripts/tests/demo-session-remaining-three-fixture.sql' "$name:/tmp/mwd/scripts/tests/demo-session-remaining-three-fixture.sql"
docker cp 'scripts/tests/demo-session-remaining-three-behavior.sql' "$name:/tmp/mwd/scripts/tests/demo-session-remaining-three-behavior.sql"
docker cp 'scripts/proposals/demo-session-remaining-three-rehearsal.sql' "$name:/tmp/mwd/scripts/proposals/demo-session-remaining-three-rehearsal.sql"
docker cp 'scripts/proposals/demo-reservation-session-guard.sql' "$name:/tmp/mwd/scripts/proposals/demo-reservation-session-guard.sql"
timeout --kill-after=5s 120s docker exec "$name" psql -X -U postgres -d "$db" -v ON_ERROR_STOP=1 -f /tmp/mwd/scripts/tests/demo-session-remaining-three-fixture.sql
echo 'PASS: disposable rehearsal completed and original definitions/data verified'
