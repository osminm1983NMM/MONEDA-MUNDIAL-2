#!/usr/bin/env bash
# Integrated differential validation: seven cases for changed origin/locale paths; not authorized yet.
# No hosted accounts, database, external network or APK. Loopback TLS only.
set -euo pipefail
if [[ $# != 1 || "$1" != --authorize-integrated-gateway-differential ]]; then
  echo 'Explicit authorization for seven integrated differential cases required.' >&2
  exit 2
fi
cd "$(git rev-parse --show-toplevel)"
[[ -z "$(git status --porcelain)" ]] || { echo 'Clean checkout required.' >&2; exit 2; }
[[ -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" ]] || { echo 'Use a verified local Docker context.' >&2; exit 2; }
[[ "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" == unix://* ]] || { echo 'Local Unix Docker socket required.' >&2; exit 2; }
# Reviewed gateway-origin correction; extract only the pinned Git blobs below.
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
while read -r expected path; do
  [[ "$(git rev-parse "HEAD:$path")" == "$expected" ]] || { echo "Source drift: $path" >&2; exit 2; }
  mkdir -p "$tmp/$(dirname "$path")"
  git cat-file blob "$expected" > "$tmp/$path"
  [[ "$(git hash-object --no-filters "$tmp/$path")" == "$expected" ]] || exit 2
done <<'PINNED_INPUTS'
ca7d5498f8e7831f4553074f6a8683d57881fb9c app.json
46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1 financial-sandbox/digital-coin-portfolio-client.cjs
386bd94d9405a8d6eeffb5375e23924b8ba48ad4 financial-sandbox/digital-coin-portfolio-contract.cjs
69d1ebf407a97debc15dbcd251e02d1c902bb3fd financial-sandbox/digital-coin-portfolio-service.cjs
9a7ad30170896a2eeff83fe41d2a632f600d4600 financial-sandbox/digital-coin-portfolio.cjs
94adef277535ebce2982128abc66a5878a0a53d6 financial-sandbox/hosted-wallet-auth.cjs
36de5060077f3c347deb4ac9c61f35d19287d742 financial-sandbox/mobile/customer-gateway-auth-screen.js
1d465d1a8b61574009e7e06e50d8abb7e053cd3d financial-sandbox/mobile/customer-gateway-auth-screen.manual.test.cjs
221bbf6df16fa3ac4ebe1c56a4d12a6e6f5dac5b financial-sandbox/mobile/customer-gateway-candidate-entry.jsx
c327bbac03ceb94f41a7e40f57ac50d199083a0b financial-sandbox/mobile/customer-gateway-host.cjs
6521b4044ffc30c718087cfc8bd8563d3fc6557f financial-sandbox/mobile/customer-gateway-screen.js
144150da650beb63e64ce785be30db17ff6ed31b financial-sandbox/mobile/customer-lab-auth-adapter.cjs
255b71c3ed20fa21d10c464e0ef7a52023646215 financial-sandbox/mobile/digital-coin-portfolio-panel.js
87ef44d9e2e9e80b71787ed1c959b125e7d85a3d financial-sandbox/mobile/remittance-status-panel.js
4ac372e73fe7d0d022aa7bfcdcd202b870d040f9 financial-sandbox/order-status-client.cjs
266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7 financial-sandbox/order-status-contract.cjs
61c98dbebe835487f01e87559f3316a6531cc492 financial-sandbox/order-status-presentation.cjs
af4e2073373e1bcfa3a1882759f5799c86e01bc6 financial-sandbox/order-status-route.cjs
62a2024a1937be6243c710814c0b965813f594d7 package-lock.json
193b7c5061c6dbf923093335a473dd6bc5159258 package.json
3892d02c5fd4259a234a04bf5654078372b55fd4 scripts/proposals/customer-hosted-lab-navigation.manual.cjs
6cadbdf77f076c3532f19143adc9e2f73e2eae56 scripts/proposals/customer-hosted-lab-read-session.manual.cjs
2b85f1824bc478db0a734e809c20f90f567b10b9 scripts/proposals/customer-lab-client.manual.cjs
57d8db67cbd3c9aa04b7bbb23d877c51b3472552 scripts/proposals/customer-lab-client.manual.test.cjs
686c2d30f644b3294e9fefad84f8e451b5b7ea5f scripts/proposals/customer-lab-http.manual.cjs
fe33731911e18e23e6b23cc01469e20db08ea4fe scripts/proposals/customer-lab-http.manual.test.cjs
4cd87f91e6e1fba449b6026ccc043b300d902042 scripts/proposals/customer-lab-https-listener.manual.cjs
c8d1b86046d43a6a6cf40d8820bd00308d0b9090 scripts/proposals/customer-lab-https-listener.manual.test.cjs
ef205c6bd048c0a5343841ec668c0dd335c1da28 scripts/proposals/customer-lab-request-service.manual.cjs
5e309b26d4ca8a99c0dab753da064f8a53565c1b scripts/proposals/customer-navigation-contract.manual.cjs
33dbc37812379b365056e52211b2e4bf18e36830 scripts/proposals/customer-session-navigation.manual.cjs
3340a2ffe421e3d148947247b67b2f8ccffe9316 scripts/proposals/financial-gateway-candidate.manual.test.cjs
774a4fd77b16245d8a647e917e2c2ec97f42f8cb scripts/stage-financial-gateway-candidate.cjs
PINNED_INPUTS
chmod -R a+rX "$tmp"
chmod 755 "$tmp"
# Use only an already available Node 22 image. No implicit pulls.
image_id="$(docker image inspect node:22 --format '{{.Id}}')"
[[ "$image_id" =~ ^sha256:[a-f0-9]{64}$ ]]
printf 'source=%s\nimage=%s\n' "$(git rev-parse HEAD)" "$image_id"
docker run --rm --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --user 1000:1000 --pids-limit 64 --memory 256m \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777 \
  --mount "type=bind,source=$tmp,target=/fixture,readonly" --workdir /fixture \
  "$image_id" bash -euc '
    set -o pipefail
    command -v openssl >/dev/null
    umask 077
    export MWD_SYNTHETIC_TLS_DIR="$(mktemp -d /tmp/mwd-tls.XXXXXX)"
    cd "$MWD_SYNTHETIC_TLS_DIR"
    for prefix in "" other-; do
      openssl req -x509 -newkey rsa:2048 -nodes -days 1 \
        -subj "/CN=gateway.example.net" \
        -addext "subjectAltName=DNS:gateway.example.net" \
        -addext "basicConstraints=critical,CA:FALSE" \
        -keyout "$prefix"key.pem -out "$prefix"cert.pem >/dev/null 2>&1
    done
    cd /fixture
    node --test --test-reporter=tap --test-timeout=40000 --test-name-pattern="^(verified navigation supports opposite display locale without altering permissions|opposite locale does not permit malformed labels or altered authorization|client and gateway round trip all supported services and both locales|Supabase root and alternate project origins rejected before TLS initialization|configuration and local TLS identity fail closed before listening|actual local TLS handshake and wallet read preserve read-only response|disposable candidate stage creates a separate package with no active gateway)$" \
      scripts/proposals/customer-lab-client.manual.test.cjs \
      scripts/proposals/customer-lab-https-listener.manual.test.cjs \
      scripts/proposals/financial-gateway-candidate.manual.test.cjs | tee "$MWD_SYNTHETIC_TLS_DIR/result.tap"
    # A successful exit alone is insufficient: a name filter may select no cases.
    for expected in "# tests 7" "# pass 7" "# fail 0" "# cancelled 0" "# skipped 0" "# todo 0"; do
      grep -Fxq "$expected" "$MWD_SYNTHETIC_TLS_DIR/result.tap" || { echo "Unexpected TAP summary" >&2; exit 1; }
    done
  '
echo 'PASS: exactly seven integrated differential cases approved'
