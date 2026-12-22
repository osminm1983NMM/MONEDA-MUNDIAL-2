#!/usr/bin/env bash
# Manual-only: 73 synthetic JavaScript tests, exact source, local trusted Node image.
# Integrated Android draft; synthetic JavaScript only. Never invoke on push. No hosted API, device, database, install or build.
set -euo pipefail
umask 077
if [[ $# != 2 || "$1" != MWD_73_CANDIDATE_ISOLATED_TESTS_AUTHORIZED ]]; then
  echo 'Explicit authorization and a trusted locally available Node 22 image ID are required.' >&2
  exit 64
fi
revision=79e82a34b0b1a446bf05af1e57e39f2933674f4a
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
  chmod 444 "$stage/$file"
done <<'MANIFEST'
d812dbf5cda15534be034ce7501f1e4eab0fdc52 App.js
fc311951064c2335a117a5c86e985296f3e3568b candidate-financial-guards.js
a687d02f8bf83ffc47d50645d31b8f0db3c6084b candidate-receipt-reader.js
32ab25433b8c9b505653a4bfb840eab8e4384a1c scripts/proposals/candidate-financial-guards.manual.test.cjs
874d469370a3408ef6b6d743af81c12fb2efdfff scripts/proposals/candidate-receipt-reader.manual.test.cjs
688508f163bc8bd4b7f69f351996ea5fe5da62c9 scripts/proposals/candidate-account-refresh.manual.test.cjs
f7b3237424a13eeb115d8def780a73d4a338bc19 scripts/proposals/candidate-operation-recovery.manual.test.cjs
MANIFEST
for gate in 'const DEMO_NETWORK_APPROVED = false;' 'const DEMO_RECEIPT_HISTORY_ENABLED = false;' 'const supabase = null;'; do
  grep -Fxq "$gate" "$stage/App.js"
done
find "$stage" -type d -exec chmod 755 {} +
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
    for expected in "# tests 73" "# pass 73" "# fail 0" "# cancelled 0" "# skipped 0" "# todo 0"; do
      grep -Fxq "$expected" /tmp/result.tap
    done
  '
printf '%s\n' 'Synthetic JavaScript gate passed. SQL, native Android and hosted acceptance remain unverified.'
