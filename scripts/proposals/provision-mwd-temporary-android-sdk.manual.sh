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
cp -R -- "$trusted/licenses" "$sdk/licenses"
manager="$sdk/cmdline-tools/latest/bin/sdkmanager"
clean=(env -i "PATH=/usr/bin:/bin" "HOME=$home" "JAVA_HOME=$JAVA_HOME" "ANDROID_HOME=$sdk" "ANDROID_SDK_ROOT=$sdk" "ANDROID_USER_HOME=$home/.android" LC_ALL=C)
# Standard SDK distribution only. Closed stdin prevents interactive acceptance.
timeout --kill-after=15s 1200s "${clean[@]}" "$manager" --sdk_root="$sdk" --channel=0 --install emulator platform-tools 'system-images;android-34;default;x86_64' </dev/null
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
