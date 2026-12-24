#!/usr/bin/env bash
# Draft only: acquire official Android SDK components in an ephemeral user-owned SDK.
# Requires separate owner approval, administrator-approved disposable runner,
# trusted preinstalled command-line tools, and independently reviewed SDK licenses.
# Does not accept licenses, change host permissions, use sudo, boot or install any APK.
set -euo pipefail
umask 077
[[ $# == 3 && "$1" == MWD_TEMP_SDK_PROVISION_AUTHORIZED ]] || exit 2
[[ "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?disposable runner temporary directory required}"
: "${JAVA_HOME:?trusted preinstalled Java required}"
[[ ! -e /dev/bus/usb && ! -L /dev/bus/usb ]] || exit 2
base="$(realpath -e "$RUNNER_TEMP")"
trusted="$(realpath -e "$2")"
work="$(realpath -e "$3")"
[[ "$work" == "$base"/mwd-sdk.* && -d "$work" && -O "$work" ]] || exit 2
[[ -z "$(find "$work" -mindepth 1 -maxdepth 1 -print -quit)" ]] || exit 2
[[ -x "$trusted/cmdline-tools/latest/bin/sdkmanager" && -x "$trusted/cmdline-tools/latest/bin/avdmanager" ]] || exit 2
[[ -d "$trusted/licenses" && ! -L "$trusted/licenses" ]] || exit 2
# Existing license records are not a substitute for authorization: caller must
# independently verify license scope and approval before starting this script.
[[ "${MWD_SDK_LICENSE_SCOPE_REVIEWED:-}" == yes ]] || exit 2
sdk="$work/sdk"
home="$work/home"
mkdir -p "$sdk/cmdline-tools" "$home"
# Reject symbolic links in these inputs rather than copy references to shared SDK.
for p in "$trusted/cmdline-tools/latest" "$trusted/licenses"; do
  [[ ! -L "$p" && -z "$(find "$p" -type l -print -quit)" ]] || exit 2
done
cp -R -- "$trusted/cmdline-tools/latest" "$sdk/cmdline-tools/latest"
# Snapshot existing license records, including names and content, privately.
# No record is printed or accepted. Reject non-regular entries and empty inventory.
license_snapshot() (
  cd "$1"
  [[ -z "$(find . -mindepth 1 ! -type f -print -quit)" ]] || exit 2
  find . -maxdepth 1 -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum --
)
license_snapshot "$trusted/licenses" > "$work/licenses-before.sha256"
[[ -s "$work/licenses-before.sha256" ]] || exit 2
cp -R -- "$trusted/licenses" "$sdk/licenses"
license_snapshot "$sdk/licenses" > "$work/licenses-copy.sha256"
cmp -s "$work/licenses-before.sha256" "$work/licenses-copy.sha256" || exit 2
manager="$sdk/cmdline-tools/latest/bin/sdkmanager"
clean=(env -i "PATH=/usr/bin:/bin" "HOME=$home" "JAVA_HOME=$JAVA_HOME" "ANDROID_HOME=$sdk" "ANDROID_SDK_ROOT=$sdk" "ANDROID_USER_HOME=$home/.android" LC_ALL=C)
# Standard SDK distribution only. Closed stdin prevents interactive acceptance.
status=0
timeout --kill-after=15s 1200s "${clean[@]}" "$manager" --sdk_root="$sdk" --channel=0 --install emulator platform-tools 'system-images;android-34;default;x86_64' </dev/null || status=$?
# Inspect even after a failed acquisition. Any new or changed license record is a hard stop.
license_snapshot "$sdk/licenses" > "$work/licenses-after.sha256"
license_snapshot "$trusted/licenses" > "$work/licenses-shared-after.sha256"
cmp -s "$work/licenses-before.sha256" "$work/licenses-after.sha256" &&
cmp -s "$work/licenses-before.sha256" "$work/licenses-shared-after.sha256" ||
  { echo 'BLOCKED: license record inventory changed'; exit 2; }
[[ "$status" == 0 ]] || { echo 'BLOCKED: SDK acquisition failed; no further action'; exit "$status"; }
echo 'Existing license record inventory unchanged; no new license accepted by this procedure.'
for f in emulator/emulator platform-tools/adb cmdline-tools/latest/bin/avdmanager; do
  [[ -f "$sdk/$f" && -x "$sdk/$f" && ! -L "$sdk/$f" ]] || exit 2
done
for f in emulator/package.xml platform-tools/package.xml system-images/android-34/default/x86_64/package.xml system-images/android-34/default/x86_64/system.img; do
  [[ -s "$sdk/$f" && ! -L "$sdk/$f" ]] || exit 2
done
# Record local digests, not an assertion of independent vendor authentication.
(cd "$sdk" && sha256sum emulator/emulator emulator/package.xml platform-tools/adb platform-tools/package.xml system-images/android-34/default/x86_64/package.xml system-images/android-34/default/x86_64/system.img > "$work/sdk-evidence.sha256")
cat "$work/sdk-evidence.sha256"
echo 'PASS: temporary SDK acquisition only. Boot, isolated network namespace, provenance and runtime acceptance remain pending.'
# Calling workflow owns the cleanup trap for the entire work directory.
