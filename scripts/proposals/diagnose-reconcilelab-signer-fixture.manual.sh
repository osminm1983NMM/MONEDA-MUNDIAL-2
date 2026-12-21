#!/usr/bin/env bash
# Independent signing diagnostic: synthetic package only, no app, network, or deployment.
# Explicit authorization required; not attached to an automatic workflow.
set -euo pipefail
umask 077
export LC_ALL=C
if [[ $# != 4 || "$1" != MWD_SYNTHETIC_SIGNER_DIAGNOSTIC_AUTHORIZED ]]; then
  echo 'Usage: script AUTHORIZATION trusted-build-tools-dir android-platform-jar new-output-dir' >&2
  exit 64
fi
tools="$(realpath -- "$2")"
platform="$(realpath -- "$3")"
out="$(realpath -m -- "$4")"
test -x "$tools/aapt" && test -x "$tools/apksigner" && test -x "$tools/zipalign"
test -f "$platform" && test ! -e "$out"
mkdir "$out"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
printf '%s\n' 'NOT APPROVED: synthetic signature diagnostic only' > "$out/status.txt"
"$tools/apksigner" version > "$out/apksigner-version.txt"
cat > "$stage/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.monedamundial.synthetic.signerfixture"
    android:versionCode="1" android:versionName="1.0">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="35"/>
    <application android:label="Synthetic signing fixture" android:allowBackup="false" android:debuggable="false"/>
</manifest>
XML
"$tools/aapt" package -f -M "$stage/AndroidManifest.xml" -I "$platform" -F "$stage/unsigned.apk"
"$tools/zipalign" -P 16 4 "$stage/unsigned.apk" "$stage/aligned.apk"
"$tools/zipalign" -c -P 16 4 "$stage/aligned.apk"
export MWD_FIXTURE_KEY_PASS="$(openssl rand -hex 24)"
keytool -genkeypair -storetype PKCS12 -keystore "$stage/fixture.p12" -alias fixture -keyalg RSA -keysize 3072 -validity 1 -dname 'CN=MWD Synthetic Fixture Only' -storepass:env MWD_FIXTURE_KEY_PASS -keypass:env MWD_FIXTURE_KEY_PASS
keytool -exportcert -keystore "$stage/fixture.p12" -alias fixture -storepass:env MWD_FIXTURE_KEY_PASS > "$stage/cert.der"
cert="$(sha256sum "$stage/cert.der" | cut -d ' ' -f 1)"
test "$(openssl x509 -inform DER -in "$stage/cert.der" -noout -fingerprint -sha256 | cut -d = -f 2 | tr -d ':' | tr A-F a-f)" = "$cert"
"$tools/apksigner" sign --ks "$stage/fixture.p12" --ks-key-alias fixture --ks-pass env:MWD_FIXTURE_KEY_PASS --key-pass env:MWD_FIXTURE_KEY_PASS --out "$stage/first.apk" "$stage/aligned.apk"
unset MWD_FIXTURE_KEY_PASS
"$tools/apksigner" verify --verbose --print-certs "$stage/first.apk" > "$out/first-signature.txt"
printf '%s\n' "$cert" > "$out/expected-cert.sha256"
# Replicate the candidate verifier's exact parser; do not relax signer policy.
python3 - "$out/first-signature.txt" "$cert" <<'PY'
import re,sys
from pathlib import Path
s=Path(sys.argv[1]).read_text()
signers=re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$',s,re.M)
def accepted(text,expected):
    values=re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$',text,re.M)
    return len(values)==1 and values[0].lower()==expected
if not accepted(s,sys.argv[2]):
    raise SystemExit('REJECT: original verifier cannot confirm fixture signer; inspect retained output')
wrong='0'*64 if sys.argv[2]!='0'*64 else '1'*64
assert not accepted(s,wrong),'wrong certificate must fail'
assert not accepted(s+'\nSigner #2 certificate SHA-256 digest: '+sys.argv[2]+'\n',sys.argv[2]),'duplicate signer must fail'
assert not accepted('',sys.argv[2]),'missing certificate must fail'
print('PASS: actual tool output and strict certificate comparison; negative parser controls')
PY
# Re-sign a previously signed APK to model the Gradle release APK input.
export MWD_FIXTURE_SECOND_PASS="$(openssl rand -hex 24)"
keytool -genkeypair -storetype PKCS12 -keystore "$stage/second.p12" -alias second -keyalg RSA -keysize 3072 -validity 1 -dname 'CN=MWD Second Synthetic Fixture Only' -storepass:env MWD_FIXTURE_SECOND_PASS -keypass:env MWD_FIXTURE_SECOND_PASS
keytool -exportcert -keystore "$stage/second.p12" -alias second -storepass:env MWD_FIXTURE_SECOND_PASS > "$stage/second.der"
second="$(sha256sum "$stage/second.der" | cut -d ' ' -f 1)"
test "$cert" != "$second"
"$tools/apksigner" sign --ks "$stage/second.p12" --ks-key-alias second --ks-pass env:MWD_FIXTURE_SECOND_PASS --key-pass env:MWD_FIXTURE_SECOND_PASS --out "$stage/resigned.apk" "$stage/first.apk"
unset MWD_FIXTURE_SECOND_PASS
"$tools/apksigner" verify --verbose --print-certs "$stage/resigned.apk" > "$out/resigned-signature.txt"
printf '%s\n' "$second" > "$out/expected-resigned-cert.sha256"
python3 - "$out/resigned-signature.txt" "$cert" "$second" <<'PY'
import re,sys
from pathlib import Path
s=Path(sys.argv[1]).read_text()
values=re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$',s,re.M)
assert len(values)==1 and values[0].lower()==sys.argv[3],'re-signing did not produce exactly the new signer'
assert sys.argv[2] not in [v.lower() for v in values],'original signer retained'
print('PASS: replacement signer verified independently')
PY
printf '%s\n' 'SYNTHETIC SIGNER DIAGNOSTIC PASS: candidate APK still not validated' > "$out/status.txt"
# Only public diagnostic metadata survives; synthetic APKs, keystores and keys are deleted.
