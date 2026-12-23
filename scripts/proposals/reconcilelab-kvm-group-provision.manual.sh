#!/usr/bin/env bash
# Proposal: scoped KVM group execution, no chmod, chown, udev or group membership edits.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_KVM_GROUP_PROVISION_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
[[ "$(id -u)" != 0 && -c /dev/kvm && "$(stat -c '%G' /dev/kvm)" == kvm ]] || exit 1
[[ "$(stat -c '%a' /dev/kvm)" == 660 ]] || exit 1
# Use sudo only to select the existing group while retaining the current unprivileged UID.
# No persistent permission changes. Fail if the runner policy disallows this.
script="$(realpath "$(dirname "$0")/reconcilelab-emulator-provision.manual.sh")"
[[ -f "$script" ]] || exit 1
sudo -n -u "$(id -un)" -g kvm -- env -i PATH=/usr/bin:/bin HOME="$HOME" ANDROID_HOME="$ANDROID_HOME" RUNNER_TEMP="$RUNNER_TEMP" GITHUB_ACTIONS=true RUNNER_ENVIRONMENT=github-hosted bash "$script" MWD_EMULATOR_PROVISION_AUTHORIZED
