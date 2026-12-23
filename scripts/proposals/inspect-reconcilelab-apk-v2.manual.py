#!/usr/bin/env python3
"""Offline APK inspection. No install, upload, signing or production approval."""
import argparse, hashlib, json, os, pathlib, re, stat, subprocess, tempfile, zipfile
import xml.etree.ElementTree as ET

PACKAGE = "com.monedamundial.app.reconcilelab"
VERSION = "2.0.0"
BLOCKED = { "SYSTEM_ALERT_WINDOW", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE",
            "RECORD_AUDIO", "CAMERA", "READ_CONTACTS", "ACCESS_FINE_LOCATION",
            "ACCESS_COARSE_LOCATION" }
NS = "{http://schemas.android.com/apk/res/android}"

def require(condition, message):
    if not condition:
        raise ValueError(message)

def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()

def execute(*args):
    return subprocess.check_output(args, stderr=subprocess.STDOUT, text=True,
                                   timeout=120)

def verified_signer_digest(output):
    """Accept only known single-signer output; never approve identity or distribution."""
    lines=output.splitlines()
    require(lines.count("Verifies")==1 and "DOES NOT VERIFY" not in lines,
            "missing positive verification")
    counts=[line for line in lines if line.startswith("Number of signers:")]
    require(counts==["Number of signers: 1"],"expected exactly one signer")
    require(not any(line.startswith("ERROR:") for line in lines),"signature errors")
    v2="Verified using v2 scheme (APK Signature Scheme v2): true" in lines
    v3="Verified using v3 scheme (APK Signature Scheme v3): true" in lines
    require(v2 or v3,"v2/v3 signature required")
    cert_lines=[line for line in lines if "certificate SHA-256 digest:" in line]
    require(len(cert_lines)==1,"ambiguous certificate digest count")
    match=re.fullmatch(r"(Signer #1|V2 Signer:) certificate SHA-256 digest: ([0-9a-fA-F]{64})",cert_lines[0])
    require(match is not None,"unrecognized signer digest format")
    require(match.group(1)!="V2 Signer:" or v2,"V2 certificate without verified v2 scheme")
    return match.group(2).lower()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_OFFLINE_APK_INSPECTION_AUTHORIZED"])
    p.add_argument("apk",type=pathlib.Path)
    p.add_argument("expected_sha256")
    p.add_argument("apksigner",type=pathlib.Path)
    p.add_argument("apkanalyzer",type=pathlib.Path)
    p.add_argument("output",type=pathlib.Path)
    a=p.parse_args()
    os.umask(0o077)
    try:
        require(re.fullmatch("[0-9a-f]{64}",a.expected_sha256),"invalid reviewed binary hash")
        require(a.apk.is_file() and not a.apk.is_symlink(),"regular APK required")
        require(not a.output.exists() and not a.output.is_symlink(),"new report path required")
        require(digest(a.apk)==a.expected_sha256,"APK digest mismatch")
        with zipfile.ZipFile(a.apk) as z:
            entries=z.infolist()
            names={i.filename for i in entries}
            require(len(names)==len(entries),"duplicate APK entries")
            require({"AndroidManifest.xml","classes.dex"}<=names,"missing binary manifest or dex")
            require(len(entries)<30000 and sum(i.file_size for i in entries)<1024**3,"oversize APK")
            for i in entries:
                q=pathlib.PurePosixPath(i.filename)
                require(not q.is_absolute() and ".." not in q.parts and chr(92) not in i.filename
                        and not stat.S_ISLNK(i.external_attr>>16),"unsafe APK member")
            require(z.testzip() is None,"corrupted APK entry")
        signature=execute(str(a.apksigner.resolve()),"verify","--verbose","--print-certs",str(a.apk.resolve()))
        signer_digest=verified_signer_digest(signature)
        xml=execute(str(a.apkanalyzer.resolve()),"manifest","print",str(a.apk.resolve()))
        root=ET.fromstring(xml)
        require(root.tag=="manifest" and root.get("package")==PACKAGE,"wrong package")
        require(root.get(NS+"versionName")==VERSION,"wrong version")
        app=root.find("application")
        require(app is not None,"missing application")
        require(app.get(NS+"allowBackup")=="false","backup not explicitly disabled")
        require(app.get(NS+"debuggable","false")=="false","debuggable APK")
        perms=sorted({v.get(NS+"name","") for v in root if v.tag.startswith("uses-permission")})
        require(not { "android.permission."+x for x in BLOCKED }&set(perms),"blocked permission present")
        require(digest(a.apk)==a.expected_sha256,"APK changed during inspection")
        report={"status":"PASS: offline binary inspection only; no production signing approval",
                "apk_sha256":a.expected_sha256,"signer_sha256":signer_digest,
                "signer_identity_approved":False,"package":PACKAGE,"version":VERSION,
                "permissions":perms,"allowBackup":False,"debuggable":False,
                "apk_bytes":a.apk.stat().st_size,"archive_entries":len(entries),
                "emulator_verified":False,"distribution_approved":False}
        with a.output.open("x",encoding="utf-8") as f:
            json.dump(report,f,indent=2);f.write("\n")
        print("PASS: inspected binary and signature cryptographically; signer identity and emulator pending.")
    except (OSError,ValueError,subprocess.SubprocessError,zipfile.BadZipFile,ET.ParseError) as e:
        p.exit(1,"REJECT APK: "+str(e)+"\n")
if __name__=="__main__":
    main()
