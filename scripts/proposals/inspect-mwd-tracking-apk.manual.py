#!/usr/bin/env python3
"""Inspect the exact signed tracking candidate APK and its decoded manifest.
Manual protected build only. Does not certify runtime behavior or distribution.
"""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS="{http://schemas.android.com/apk/res/android}"
PACKAGE="com.monedamundial.app.reconcilelab"
ALLOWED={"android.permission.VIBRATE",PACKAGE+".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"}
BLOCKED={"android.permission."+name for name in (
 "INTERNET","ACCESS_NETWORK_STATE","SYSTEM_ALERT_WINDOW","READ_EXTERNAL_STORAGE",
 "WRITE_EXTERNAL_STORAGE","RECORD_AUDIO","CAMERA","READ_CONTACTS","ACCESS_FINE_LOCATION",
 "ACCESS_COARSE_LOCATION","USE_BIOMETRIC","USE_FINGERPRINT")}
EXPECTED_ABIS={"arm64-v8a":183,"x86_64":62}
def require(ok,reason):
    if not ok: raise ValueError(reason)
def inspect_manifest(data):
    require(0<len(data)<=2*1024*1024,"invalid manifest size")
    xml=data.decode("utf-8")
    require(not re.search(r"<!\s*(DOCTYPE|ENTITY)",xml,re.I),"unexpected XML declaration")
    root=ET.fromstring(xml)
    require(root.tag=="manifest" and root.get("package")==PACKAGE,"unexpected candidate package")
    require(root.get(NS+"versionName")=="2.0.0" and not root.get("split") and not root.get(NS+"split"),"unexpected version or split")
    apps=root.findall("application")
    require(len(apps)==1,"one application required")
    app=apps[0]
    require(app.get(NS+"allowBackup")=="false","backup enabled")
    require(app.get(NS+"debuggable","false")=="false","debuggable build")
    require(app.get(NS+"testOnly","false")=="false","test-only build")
    actual=set()
    for child in root:
        if child.tag.startswith("uses-permission"):
            require(child.tag in {"uses-permission","uses-permission-sdk-23","uses-permission-sdk-m"},"unknown permission element")
            name=child.get(NS+"name","")
            require(re.fullmatch(r"[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+",name) is not None,"invalid permission")
            actual.add(name)
    require(not (actual&BLOCKED) and actual<=ALLOWED,"unexpected or prohibited actual permission")
    return sorted(actual)
def inspect_archive(path):
    require(path.is_file() and not path.is_symlink() and path.stat().st_size>0,"invalid APK")
    with zipfile.ZipFile(path) as z:
        entries=z.infolist()
        names={e.filename for e in entries}
        require(len(names)==len(entries) and {"AndroidManifest.xml","classes.dex","assets/index.android.bundle"}<=names,"missing or duplicate APK entries")
        require(z.getinfo("assets/index.android.bundle").file_size>0,"empty JS bundle")
        require(z.testzip() is None,"ZIP integrity check failed")
        actual_abis={e.filename.split("/")[1] for e in entries if e.filename.startswith("lib/") and e.filename.endswith(".so")}
        require(actual_abis==set(EXPECTED_ABIS),"unexpected native ABI set")
        counts={}
        for abi,machine in EXPECTED_ABIS.items():
            libs=[e for e in entries if e.filename.startswith("lib/"+abi+"/") and e.filename.endswith(".so")]
            require(bool(libs),"missing native ABI")
            for e in libs:
                with z.open(e) as f: header=f.read(64)
                require(len(header)==64 and header[:7]==b"\x7fELF\x02\x01\x01" and int.from_bytes(header[18:20],"little")==machine,"invalid ELF64 ABI")
            counts[abi]=len(libs)
        return counts
def main():
    require(len(sys.argv)==4 and sys.argv[1]=="MWD_TRACKING_APK_INSPECTION_AUTHORIZED","explicit authorization required")
    manifest,apk=map(Path,sys.argv[2:])
    require(manifest.is_file() and not manifest.is_symlink(),"invalid decoded manifest")
    data=manifest.read_bytes()
    permissions=inspect_manifest(data)
    abis=inspect_archive(apk)
    print(json.dumps({"status":"TRACKING_APK_STATIC_INSPECTION_OK","package":PACKAGE,"version":"2.0.0",
     "permissions":permissions,"abis":abis,"manifestSha256":hashlib.sha256(data).hexdigest(),
     "archiveVerified":True,"bundledJsPresent":True,"runtimeVerified":False,"installed":False},sort_keys=True))
if __name__=="__main__":
    try: main()
    except (OSError,ValueError,ET.ParseError,zipfile.BadZipFile) as exc:
        print("REJECT APK: "+str(exc),file=sys.stderr)
        raise SystemExit(1)
