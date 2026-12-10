#!/usr/bin/env python3
"""Offline comparison of two CI-approved LAB ZIP artifacts; never installs APKs.
Does not cryptographically validate the APK signature: require CI apksigner
success independently, and compare the actual installed certificate before updating.
"""
import argparse
import hashlib
import io
import re
import struct
import zipfile
from pathlib import Path

APK = "MonedaMundial-LAB-Unificado.apk"
PREVIOUS_ZIP = "8c7013373359a99fd82cafa2d1db53bb1e42cc2d08aba2f95ba29022c4b23bdf"
PREVIOUS_REVISION = "f777a1230c1956cd6abea480422ef819e8865f36"
PREVIOUS_CERT = "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c"
PACKAGE = "com.monedamundial.unifiedlab"
def require(condition, message):
    if not condition:
        raise ValueError(message)
def digest(data):
    return hashlib.sha256(data).hexdigest()
def u32(data, offset):
    return struct.unpack_from("<I", data, offset)[0]
def u64(data, offset):
    return struct.unpack_from("<Q", data, offset)[0]
def part(data, offset=0):
    require(0 <= offset <= len(data)-4, "Invalid signature length")
    end = offset+4+u32(data,offset)
    require(end <= len(data), "Truncated signature field")
    return data[offset+4:end], end
def cert_hash(apk):
    # APK v2 certificate extraction, not verification of the signed content.
    e = apk.rfind(b"PK\x05\x06", max(0,len(apk)-65557))
    require(e >= 0 and e+22 <= len(apk), "Missing ZIP end record")
    require(e+22+struct.unpack_from("<H",apk,e+20)[0] == len(apk), "Invalid ZIP end record")
    cd = u32(apk,e+16)
    require(32 <= cd <= e and apk[cd-16:cd] == b"APK Sig Block 42", "Missing signing block")
    size = u64(apk,cd-24)
    require(24 <= size <= cd-8, "Invalid signing block size")
    p = cd-size
    require(u64(apk,p-8)==size,"Inconsistent signing block")
    result=[]
    while p < cd-24:
        require(p+12 <= cd-24,"Truncated signature entry")
        n = u64(apk,p)
        require(4 <= n <= cd-24-p-8,"Invalid signature entry")
        if u32(apk,p+8)==0x7109871a:
            value=apk[p+12:p+8+n]
            seq,end=part(value)
            require(end==len(value),"Unexpected v2 data")
            signer,end=part(seq)
            require(end==len(seq),"Expected one signer")
            signed,_=part(signer)
            _,offset=part(signed)
            certs,_=part(signed,offset)
            cert,end=part(certs)
            require(end==len(certs) and len(cert)>0,"Expected one signing certificate")
            result.append(digest(cert))
        p += 8+n
    require(p==cd-24 and len(result)==1,"Expected one APK v2 signing block")
    return result[0]
def inspect(path,expected_zip,revision,run):
    require(re.fullmatch(r"[a-f0-9]{64}",expected_zip),"Invalid expected ZIP digest")
    require(re.fullmatch(r"[a-f0-9]{40}",revision),"Invalid revision")
    require(path.stat().st_size < 128*1024*1024,"Archive too large")
    raw=path.read_bytes()
    require(digest(raw)==expected_zip,"ZIP digest mismatch")
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names=z.namelist()
        require(len(names)==len(set(names)),"Duplicate ZIP entries")
        required=[APK,"SHA256SUMS","revision.txt","emulator-validation.txt","unified-signature.txt","unified-badging.txt"]
        for name in required:
            info=z.getinfo(name)
            require(info.file_size < (128*1024*1024 if name==APK else 1024*1024),"Oversized entry")
        def read(name): return z.read(name).decode("utf-8")
        require(read("revision.txt").strip()==revision,"Revision mismatch")
        smoke=dict(line.split("=",1) for line in read("emulator-validation.txt").splitlines())
        require(smoke.get("revision")==revision and smoke.get("run_id")==run and smoke.get("smoke")=="passed","Emulator evidence mismatch")
        apk=z.read(APK)
        require(read("SHA256SUMS").split()==[digest(apk),APK],"APK digest mismatch")
        require("package: name='"+PACKAGE+"'" in read("unified-badging.txt"),"Package mismatch")
        cert=cert_hash(apk)
        report=read("unified-signature.txt")
        require("Verified using v2 scheme (APK Signature Scheme v2): true" in report,"No successful CI signature report")
        require(re.findall(r"certificate SHA-256 digest: ([a-f0-9]{64})",report)==[cert],"Certificate report mismatch")
        return digest(apk),cert
def main():
    p=argparse.ArgumentParser()
    p.add_argument("previous",type=Path)
    p.add_argument("candidate",type=Path)
    p.add_argument("--candidate-zip-sha256",required=True)
    p.add_argument("--candidate-revision",required=True)
    p.add_argument("--candidate-run-id",required=True)
    a=p.parse_args()
    old,old_cert=inspect(a.previous,PREVIOUS_ZIP,PREVIOUS_REVISION,"48585494858")
    require(old_cert==PREVIOUS_CERT,"Prior certificate does not match pinned reference")
    new,new_cert=inspect(a.candidate,a.candidate_zip_sha256,a.candidate_revision,a.candidate_run_id)
    print("Previous APK SHA256:",old)
    print("Candidate APK SHA256:",new)
    print("Previous certificate:",old_cert)
    print("Candidate certificate:",new_cert)
    require(old_cert==new_cert,"Different certificates: DO NOT uninstall or force update")
    print("Artifact certificate fingerprints match. Installed device certificate and physical acceptance remain pending.")
if __name__=="__main__":
    main()
