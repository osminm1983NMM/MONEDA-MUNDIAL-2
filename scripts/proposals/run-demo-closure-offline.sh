#!/usr/bin/env bash
# Explicitly authorized offline tests only. No builds, credentials, SQL or deployment.
# Invoke from the repo: bash scripts/proposals/run-demo-closure-offline.sh --execute-isolated <40-char-commit> <trusted-local-node22-image>
set -euo pipefail
if [[ $# != 3 || "$1" != --execute-isolated || ! "$2" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: $0 --execute-isolated <40-char-commit> <trusted-local-node22-image>" >&2
  exit 64
fi
revision="$2"
image="$3"
root="$(git rev-parse --show-toplevel)"
git -C "$root" cat-file -e "$revision^{commit}"
image_id="$(docker image inspect --format '{{.Id}}' "$image")"
[[ "$image_id" =~ ^sha256:[0-9a-f]{64}$ ]] || exit 65
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
# Only explicitly enumerated tracked source; never mount working tree, .git,
# .env, home, database files, host Docker socket, or cached credentials.
git -C "$root" archive "$revision" --   account-projection.js operation-journal.js auth-storage.js   conversion-recovery-contract.js conversion-journal.js pickup-journal.js   password-recovery.js   scripts/proposals/demo-account-journal-closure.test.cjs   scripts/proposals/demo-closure-journals.test.cjs   scripts/proposals/demo-password-recovery.test.cjs | tar -xf - -C "$scratch"
printf 'revision=%s\nimage=%s\nscope=offline-synthetic-only\n' "$revision" "$image_id"
docker run --rm --pull=never --network none --read-only   --cap-drop ALL --security-opt no-new-privileges   --user "$(id -u):$(id -g)" --pids-limit 128 --memory 512m   --mount "type=bind,source=$scratch,target=/candidate,readonly"   --tmpfs /tmp:rw,noexec,nosuid,size=32m   --workdir /candidate --entrypoint /bin/sh "$image_id" -ec '
    node -e "if(process.versions.node.split(\".\")[0]!==\"22\") process.exit(65); console.log(process.version)"
    node --test scripts/proposals/demo-account-journal-closure.test.cjs \
      scripts/proposals/demo-closure-journals.test.cjs \
      scripts/proposals/demo-password-recovery.test.cjs
  '
echo "Offline command succeeded. Review TAP case count and failures; not release approval."
