#!/usr/bin/env bash
# Prepared only. Execute exclusively after explicit authorization for synthetic validation.
# No dependencies installed; no network, hosted credentials, APK or database.
set -euo pipefail
if [[ $# != 1 || "$1" != --authorize-synthetic-navigation-validation ]]; then
  echo 'Explicit authorization for synthetic validation required.' >&2
  exit 2
fi
cd "$(git rev-parse --show-toplevel)"
[[ -z "$(git status --porcelain)" ]] || { echo 'Clean checkout required.' >&2; exit 2; }
# Pin every source and test in the reviewed transitive local dependency set.
test "$(git hash-object 'financial-sandbox/digital-coin-portfolio-client.cjs')" = '46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1'
test "$(git hash-object 'financial-sandbox/digital-coin-portfolio-contract.cjs')" = '386bd94d9405a8d6eeffb5375e23924b8ba48ad4'
test "$(git hash-object 'financial-sandbox/digital-coin-portfolio-service.cjs')" = '69d1ebf407a97debc15dbcd251e02d1c902bb3fd'
test "$(git hash-object 'financial-sandbox/digital-coin-portfolio.cjs')" = '9a7ad30170896a2eeff83fe41d2a632f600d4600'
test "$(git hash-object 'financial-sandbox/hosted-wallet-auth.cjs')" = '94adef277535ebce2982128abc66a5878a0a53d6'
test "$(git hash-object 'financial-sandbox/order-status-client.cjs')" = '4ac372e73fe7d0d022aa7bfcdcd202b870d040f9'
test "$(git hash-object 'financial-sandbox/order-status-contract.cjs')" = '266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7'
test "$(git hash-object 'financial-sandbox/order-status-route.cjs')" = 'af4e2073373e1bcfa3a1882759f5799c86e01bc6'
test "$(git hash-object 'scripts/proposals/customer-hosted-lab-navigation.manual.cjs')" = '3892d02c5fd4259a234a04bf5654078372b55fd4'
test "$(git hash-object 'scripts/proposals/customer-hosted-lab-navigation.manual.test.cjs')" = '60b9b04ab710c4336d9cfa85def3e49fcd2f7945'
test "$(git hash-object 'scripts/proposals/customer-hosted-lab-read-session.manual.cjs')" = '6cadbdf77f076c3532f19143adc9e2f73e2eae56'
test "$(git hash-object 'scripts/proposals/customer-hosted-lab-read-session.manual.test.cjs')" = '511b5b842c70f5a83ae5a2deaf6bc63cca725a94'
test "$(git hash-object 'scripts/proposals/customer-navigation-contract.manual.cjs')" = '5e309b26d4ca8a99c0dab753da064f8a53565c1b'
test "$(git hash-object 'scripts/proposals/customer-navigation-contract.manual.test.cjs')" = 'c8a0fe6f128b6dbe9d822a95905b58bc15a0a57d'
test "$(git hash-object 'scripts/proposals/customer-session-navigation.manual.cjs')" = '33dbc37812379b365056e52211b2e4bf18e36830'
test "$(git hash-object 'scripts/proposals/customer-session-navigation.manual.test.cjs')" = '404630ffd32882aefffa0d76daab8abb0d0f16d6'
# Only a previously installed Node 22 image; never implicitly pull.
image_id="$(docker image inspect node:22 --format '{{.Id}}')"
[[ "$image_id" =~ ^sha256:[a-f0-9]{64}$ ]]
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
# Copy only the pinned files. Never mount the checkout, credentials or socket.
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/digital-coin-portfolio-client.cjs' "$tmp/financial-sandbox/digital-coin-portfolio-client.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/digital-coin-portfolio-contract.cjs' "$tmp/financial-sandbox/digital-coin-portfolio-contract.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/digital-coin-portfolio-service.cjs' "$tmp/financial-sandbox/digital-coin-portfolio-service.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/digital-coin-portfolio.cjs' "$tmp/financial-sandbox/digital-coin-portfolio.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/hosted-wallet-auth.cjs' "$tmp/financial-sandbox/hosted-wallet-auth.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/order-status-client.cjs' "$tmp/financial-sandbox/order-status-client.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/order-status-contract.cjs' "$tmp/financial-sandbox/order-status-contract.cjs"
mkdir -p "$tmp/financial-sandbox"; cp -- 'financial-sandbox/order-status-route.cjs' "$tmp/financial-sandbox/order-status-route.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-hosted-lab-navigation.manual.cjs' "$tmp/scripts/proposals/customer-hosted-lab-navigation.manual.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-hosted-lab-navigation.manual.test.cjs' "$tmp/scripts/proposals/customer-hosted-lab-navigation.manual.test.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-hosted-lab-read-session.manual.cjs' "$tmp/scripts/proposals/customer-hosted-lab-read-session.manual.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-hosted-lab-read-session.manual.test.cjs' "$tmp/scripts/proposals/customer-hosted-lab-read-session.manual.test.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-navigation-contract.manual.cjs' "$tmp/scripts/proposals/customer-navigation-contract.manual.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-navigation-contract.manual.test.cjs' "$tmp/scripts/proposals/customer-navigation-contract.manual.test.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-session-navigation.manual.cjs' "$tmp/scripts/proposals/customer-session-navigation.manual.cjs"
mkdir -p "$tmp/scripts/proposals"; cp -- 'scripts/proposals/customer-session-navigation.manual.test.cjs' "$tmp/scripts/proposals/customer-session-navigation.manual.test.cjs"
chmod -R a+rX "$tmp"
chmod 755 "$tmp"
printf 'source=%s\nimage=%s\n' "$(git rev-parse HEAD)" "$image_id"
docker run --rm --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --user 1000:1000 --pids-limit 64 --memory 256m \
  --mount "type=bind,source=$tmp,target=/fixture,readonly" --workdir /fixture \
  "$image_id" node --test 'scripts/proposals/customer-hosted-lab-navigation.manual.test.cjs' 'scripts/proposals/customer-hosted-lab-read-session.manual.test.cjs' 'scripts/proposals/customer-navigation-contract.manual.test.cjs' 'scripts/proposals/customer-session-navigation.manual.test.cjs'
echo 'PASS: exact synthetic navigation and reader tests completed'
