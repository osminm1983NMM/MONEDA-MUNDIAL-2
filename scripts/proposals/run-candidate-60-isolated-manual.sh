#!/usr/bin/env bash
# Manual-only: 60 synthetic JavaScript tests, exact source, local trusted Node image.
# Never invoke on push. No hosted API, device, database, install or build.
set -euo pipefail
if [[ $# != 2 || "$1" != MWD_60_ISOLATED_TESTS_AUTHORIZED ]]; then
  echo 'Explicit authorization and a trusted locally available Node 22 image ID are required.' >&2
  exit 64
fi
revision=54e8bfe4953022024da5f2345dfd8714b3200aa4
export GIT_NO_LAZY_FETCH=1
root="$(git rev-parse --show-toplevel)"
cd "$root"
test -z "$(git status --porcelain --untracked-files=all)"
git cat-file -e "$revision^{commit}"
[[ "$2" =~ ^sha256:[0-9a-f]{64}$ ]]
image="$(docker image inspect --format '{{.Id}}' "$2")"
test "$image" = "$2"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
while read -r sha file; do
  test "$(git rev-parse "$revision:$file")" = "$sha"
  mkdir -p "$stage/$(dirname "$file")"
  git show "$revision:$file" > "$stage/$file"
  test "$(git hash-object "$stage/$file")" = "$sha"
done <<'MANIFEST'
d812dbf5cda15534be034ce7501f1e4eab0fdc52 App.js
9a5b5a28f08989aeafb282665f8d41d452c4e858 candidate-financial-guards.js
a687d02f8bf83ffc47d50645d31b8f0db3c6084b candidate-receipt-reader.js
ba75e0bc5affad1a88ae6946bd23cf1ae126c4ac scripts/proposals/candidate-financial-guards.manual.test.cjs
874d469370a3408ef6b6d743af81c12fb2efdfff scripts/proposals/candidate-receipt-reader.manual.test.cjs
688508f163bc8bd4b7f69f351996ea5fe5da62c9 scripts/proposals/candidate-account-refresh.manual.test.cjs
f7b3237424a13eeb115d8def780a73d4a338bc19 scripts/proposals/candidate-operation-recovery.manual.test.cjs
MANIFEST
for gate in 'const DEMO_NETWORK_APPROVED = false;' 'const DEMO_RECEIPT_HISTORY_ENABLED = false;' 'const supabase = null;'; do
  grep -Fxq "$gate" "$stage/App.js"
done
chmod 755 "$stage"
printf 'Source revision: %s\nLocal trusted image: %s\n' "$revision" "$image"
docker run --rm --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 64 --memory 256m \
  --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,noexec,nosuid,size=32m \
  --mount "type=bind,source=$stage,target=/work,readonly" --workdir /work \
  --entrypoint /bin/sh "$image" -ec '
    export LC_ALL=C
    node --version
    test "$(node -p "process.versions.node.split(\".\")[0]")" = 22
    env -i PATH="$PATH" LC_ALL=C node --test --test-reporter=tap \
      scripts/proposals/candidate-financial-guards.manual.test.cjs \
      scripts/proposals/candidate-receipt-reader.manual.test.cjs \
      scripts/proposals/candidate-account-refresh.manual.test.cjs \
      scripts/proposals/candidate-operation-recovery.manual.test.cjs > /tmp/result.tap || { cat /tmp/result.tap; exit 1; }
    cat /tmp/result.tap
    for expected in "# tests 60" "# pass 60" "# fail 0" "# cancelled 0" "# skipped 0" "# todo 0"; do
      grep -Fxq "$expected" /tmp/result.tap
    done
  '
printf '%s\n' 'Synthetic JavaScript gate passed. SQL, native Android and hosted acceptance remain unverified.'
