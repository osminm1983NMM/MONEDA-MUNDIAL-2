#!/usr/bin/env bash
# Manual-only synthetic candidate staging and SDK adapter validation (no native build or SDK); requires specific authorization.
# No hosted accounts, database, network access, APK, package installation or listener.
set -euo pipefail
if [[ $# != 1 || "$1" != --authorize-synthetic-candidate-validation ]]; then
  echo 'Explicit authorization for candidate validation required.' >&2
  exit 2
fi
cd "$(git rev-parse --show-toplevel)"
[[ -z "$(git status --porcelain)" ]] || { echo 'Clean checkout required.' >&2; exit 2; }
[[ -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" ]] || { echo 'Use a verified local Docker context.' >&2; exit 2; }
[[ "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" == unix://* ]] || { echo 'Local Unix Docker socket required.' >&2; exit 2; }
# These inputs are from e7bcad7903ece99ff0a04d1e377318dca5a54c7b; do not copy mutable working files.
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
while read -r expected path; do
  [[ "$(git rev-parse "HEAD:$path")" == "$expected" ]] || { echo "Source drift: $path" >&2; exit 2; }
  mkdir -p "$tmp/$(dirname "$path")"
  git cat-file blob "$expected" > "$tmp/$path"
  [[ "$(git hash-object --no-filters "$tmp/$path")" == "$expected" ]] || exit 2
done <<'PINNED_INPUTS'
ca7d5498f8e7831f4553074f6a8683d57881fb9c app.json
193b7c5061c6dbf923093335a473dd6bc5159258 package.json
62a2024a1937be6243c710814c0b965813f594d7 package-lock.json
221bbf6df16fa3ac4ebe1c56a4d12a6e6f5dac5b financial-sandbox/mobile/customer-gateway-candidate-entry.jsx
144150da650beb63e64ce785be30db17ff6ed31b financial-sandbox/mobile/customer-lab-auth-adapter.cjs
0555b8bba2419d96d51bfee4ce6e9ec17ae8b3bf financial-sandbox/mobile/customer-gateway-auth-screen.js
6521b4044ffc30c718087cfc8bd8563d3fc6557f financial-sandbox/mobile/customer-gateway-screen.js
c327bbac03ceb94f41a7e40f57ac50d199083a0b financial-sandbox/mobile/customer-gateway-host.cjs
255b71c3ed20fa21d10c464e0ef7a52023646215 financial-sandbox/mobile/digital-coin-portfolio-panel.js
87ef44d9e2e9e80b71787ed1c959b125e7d85a3d financial-sandbox/mobile/remittance-status-panel.js
46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1 financial-sandbox/digital-coin-portfolio-client.cjs
386bd94d9405a8d6eeffb5375e23924b8ba48ad4 financial-sandbox/digital-coin-portfolio-contract.cjs
266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7 financial-sandbox/order-status-contract.cjs
61c98dbebe835487f01e87559f3316a6531cc492 financial-sandbox/order-status-presentation.cjs
32fc6b378ad4f7708519708505e6a5566521431f scripts/proposals/customer-lab-client.manual.cjs
5e309b26d4ca8a99c0dab753da064f8a53565c1b scripts/proposals/customer-navigation-contract.manual.cjs
e091c3e6c5a765bc83851da2b46e2716d43b123e scripts/stage-financial-gateway-candidate.cjs
3340a2ffe421e3d148947247b67b2f8ccffe9316 scripts/proposals/financial-gateway-candidate.manual.test.cjs
PINNED_INPUTS
chmod -R a+rX "$tmp"
chmod 755 "$tmp"
# Use only an already available Node 22 image. No implicit pulls.
image_id="$(docker image inspect node:22 --format '{{.Id}}')"
[[ "$image_id" =~ ^sha256:[a-f0-9]{64}$ ]]
printf 'source=%s\nimage=%s\n' "$(git rev-parse HEAD)" "$image_id"
docker run --rm --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --user 1000:1000 --pids-limit 64 --memory 256m \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777 --mount "type=bind,source=$tmp,target=/fixture,readonly" --workdir /fixture \
  "$image_id" node --test --test-timeout=40000 scripts/proposals/financial-gateway-candidate.manual.test.cjs
echo 'PASS: differential synthetic candidate suite completed'
