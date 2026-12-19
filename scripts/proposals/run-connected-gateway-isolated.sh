#!/usr/bin/env bash
# Explicitly authorized isolated validation only. No network, database or APK.
set -euo pipefail
if [[ $# != 3 || "$1" != --execute-isolated || ! "$2" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: bash $0 --execute-isolated <approved-revision> <trusted-local-node22-image>" >&2; exit 64
fi
revision="$2"
export GIT_NO_LAZY_FETCH=1
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain)"
image="$(docker image inspect --format '{{.Id}}' "$3")"
[[ "$image" =~ ^sha256:[0-9a-f]{64}$ ]]
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
git archive "$revision" \
  scripts/proposals/identity-financial-restricted-gateway.manual.test.cjs \
  scripts/proposals/identity-financial-restricted-gateway.draft.cjs \
  scripts/proposals/identity-financial-wire-server.draft.cjs \
  financial-sandbox/identity-financial-wire-contract.draft.cjs \
  financial-sandbox/order-status-contract.cjs \
  lab-connected/connection-gate.cjs | tar -x -C "$stage"
chmod 755 "$stage"
printf 'Source: %s\nImage: %s\n' "$revision" "$image"
docker run --rm --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 64 --memory 256m \
  --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,noexec,nosuid,size=32m \
  --mount "type=bind,source=$stage,target=/work,readonly" --workdir /work \
  --entrypoint /bin/sh "$image" -ec '
    test "$(node -p "process.versions.node.split(\".\")[0]")" = 22
    node --test scripts/proposals/identity-financial-restricted-gateway.manual.test.cjs
  '
