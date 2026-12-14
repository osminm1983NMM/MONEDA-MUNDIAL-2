#!/usr/bin/env bash
# Manual-only synthetic TLS listener validation; requires specific authorization.
# No hosted accounts, database, external network or APK. Loopback TLS only.
set -euo pipefail
if [[ $# != 1 || "$1" != --authorize-server-origin-validation ]]; then
  echo 'Explicit authorization for synthetic TLS validation required.' >&2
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
46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1 financial-sandbox/digital-coin-portfolio-client.cjs
386bd94d9405a8d6eeffb5375e23924b8ba48ad4 financial-sandbox/digital-coin-portfolio-contract.cjs
69d1ebf407a97debc15dbcd251e02d1c902bb3fd financial-sandbox/digital-coin-portfolio-service.cjs
9a7ad30170896a2eeff83fe41d2a632f600d4600 financial-sandbox/digital-coin-portfolio.cjs
94adef277535ebce2982128abc66a5878a0a53d6 financial-sandbox/hosted-wallet-auth.cjs
4ac372e73fe7d0d022aa7bfcdcd202b870d040f9 financial-sandbox/order-status-client.cjs
266efdbb0fe9f7adc4c1de4dcbbe8f9c5e4d0cf7 financial-sandbox/order-status-contract.cjs
af4e2073373e1bcfa3a1882759f5799c86e01bc6 financial-sandbox/order-status-route.cjs
3892d02c5fd4259a234a04bf5654078372b55fd4 scripts/proposals/customer-hosted-lab-navigation.manual.cjs
6cadbdf77f076c3532f19143adc9e2f73e2eae56 scripts/proposals/customer-hosted-lab-read-session.manual.cjs
2b85f1824bc478db0a734e809c20f90f567b10b9 scripts/proposals/customer-lab-client.manual.cjs
686c2d30f644b3294e9fefad84f8e451b5b7ea5f scripts/proposals/customer-lab-http.manual.cjs
ef205c6bd048c0a5343841ec668c0dd335c1da28 scripts/proposals/customer-lab-request-service.manual.cjs
5e309b26d4ca8a99c0dab753da064f8a53565c1b scripts/proposals/customer-navigation-contract.manual.cjs
33dbc37812379b365056e52211b2e4bf18e36830 scripts/proposals/customer-session-navigation.manual.cjs
4cd87f91e6e1fba449b6026ccc043b300d902042 scripts/proposals/customer-lab-https-listener.manual.cjs
c8d1b86046d43a6a6cf40d8820bd00308d0b9090 scripts/proposals/customer-lab-https-listener.manual.test.cjs
PINNED_INPUTS
chmod -R a+rX "$tmp"
chmod 755 "$tmp"
# Use only an already available Node 22 image. No implicit pulls.
image_id="$(docker image inspect node:22 --format '{{.Id}}')"
[[ "$image_id" =~ ^sha256:[a-f0-9]{64}$ ]]
printf 'source=%s\nimage=%s\n' "$(git rev-parse HEAD)" "$image_id"
docker run --rm --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --user 1000:1000 --pids-limit 64 --memory 256m \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777 \
  --mount "type=bind,source=$tmp,target=/fixture,readonly" --workdir /fixture \
  "$image_id" bash -euc '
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
    node --test --test-timeout=40000 --test-name-pattern="Supabase root and alternate project origins|configuration and local TLS identity" scripts/proposals/customer-lab-https-listener.manual.test.cjs
  '
echo 'PASS: focused server origin configuration checks completed'
