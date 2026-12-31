#!/usr/bin/env bash
# Run only in the transient, network-isolated compatibility stage.
set -euo pipefail
umask 077
[[ $# == 2 && "$1" == MWD_COMPATIBILITY_OFFLINE_AUTHORIZED ]]
[[ "$(id -u)" != 0 && "$(readlink /proc/self/ns/net)" != "$2" ]]
[[ "$(findmnt -n -o PROPAGATION --target /)" == private ]]
[[ "$(pwd -P)" == "$(realpath "$RUNNER_TEMP")"/mwd-sdk54-compat.* ]]
test "$(ip -o link show | wc -l)" -eq 1
test -z "$(ip route show)"
test -z "$(ip -6 route show)"
grep -Eq '^NoNewPrivs:[[:space:]]+1$' /proc/self/status
for field in CapInh CapPrm CapEff CapBnd CapAmb; do
  grep -Eq "^${field}:[[:space:]]+0+$" /proc/self/status
done
for fd in "/proc/$$/fd/"*; do
  [[ -L "$fd" ]] || continue
  if ! dest="$(readlink -- "$fd")"; then
    [[ ! -L "$fd" ]] || exit 3
    continue
  fi
  [[ "$dest" != socket:* ]] || exit 3
done
test "$(node --version)" = v22.24.0
echo 'MWD_COMPAT_PASS {"name":"private_network_no_external_routes"}'
# npm ls is local; verify the installed dependency graph before using the CLI.
npm ls --all --omit=dev --json > npm-tree.json
node -e 'const t=require("./npm-tree.json"); if(t.problems?.length)throw Error(JSON.stringify(t.problems)); console.log("MWD_COMPAT_PASS "+JSON.stringify({name:"installed_dependency_graph_no_reported_problems"}));'
./node_modules/.bin/expo install --check 2>&1 | tee expo-compatibility.log
# A zero exit due to a skipped validation is not a compatibility result.
grep -Eiq 'Dependencies are up to date|All dependencies are up to date' expo-compatibility.log
echo 'MWD_COMPAT_PASS {"name":"expo_sdk54_dependency_compatibility"}'
node compatibility-fixture.cjs MWD_COMPATIBILITY_FIXTURE_AUTHORIZED
node scoped-compatibility-fixture.cjs MWD_SCOPED_COMPATIBILITY_AUTHORIZED a88610558d3a0342d0b25c98fe69896e722a36e477a5a6ab9e64ddc69a8cdad9 27bc34075ab2f0ccd475b5d15f3945e4c2e5759e524be364554d620d66d7da79
sha256sum --check --strict checked-inputs.sha256
test ! -e android && test ! -e ios
test -z "$(find . -maxdepth 2 -type f -name '*.apk' -print -quit)"
echo 'MWD_COMPAT_PASS {"name":"inputs_unchanged_no_native_build"}'
echo 'MWD_COMPATIBILITY_ONLY_COMPLETE no_build=true no_runtime=true no_lifecycle=true'
