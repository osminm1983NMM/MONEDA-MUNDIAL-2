#!/usr/bin/env python3
"""Synthetic regression cases only. No emulator, network, APK or financial access."""
import hashlib
import json
import os
from pathlib import Path
import runpy
import struct
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zlib

HERE=Path(__file__).resolve().parent
AUDIT=HERE/"audit-mwd-combined-capture-bundle.manual.py"
REVIEW=HERE/"review-mwd-combined-quote-ui.manual.py"
def sha(data): return hashlib.sha256(data).hexdigest()
def blob(path):
    data=path.read_bytes()
    return hashlib.sha1(("blob %d\0"%len(data)).encode()+data).hexdigest()
assert blob(AUDIT)=="ba7db88b058343f1d04783779ac58a05e02f109e"
assert blob(REVIEW)=="584b385a0468c008a5101cc7b2de9a007ac184a7"
C=runpy.run_path(str(REVIEW))
PHASES=tuple(C["STATES"])
APK="a"*64
SIGNER="b"*64
W,H=240,320

def chunk(kind,data):
    return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data))
def png():
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",W,H,8,2,0,0,0))+
            chunk(b"IDAT",zlib.compress((b"\0"+b"\x00"*(3*W))*H))+chunk(b"IEND",b""))
def xml(phase):
    amount,principal,total,dest=C["STATES"][phase]
    labels=C["BASE"]|({C["INVALID"]} if principal is None else
        {C["NOTICE"],"Principal: "+principal,"Comisión ficticia: USD 2.00",
         "Total ficticio: "+total,"Destino ficticio: "+dest})
    root=ET.Element("hierarchy")
    attrs={"package":C["PACKAGE"],"password":"false","clickable":"false",
           "long-clickable":"false","bounds":"[0,0][100,20]","visible-to-user":"true"}
    for label in sorted(labels):
        ET.SubElement(root,"node",{**attrs,"class":"android.widget.TextView","text":label})
    ET.SubElement(root,"node",{**attrs,"class":"android.widget.EditText",
                  "text":amount,"content-desc":C["FIELD"]})
    return ET.tostring(root,encoding="utf-8")

class SyntheticBundle(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix="mwd-synthetic-bundle-")
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.manifest={"revision":C["REVISION"],"apk_sha256":APK,"signer_sha256":SIGNER,
             "review_blob":blob(REVIEW),"status":"STRUCTURAL_INTERACTION_CHECKS_COMPLETE",
             "independent_acceptance":False,"captures":[]}
        for phase in PHASES:
            item={"phase":phase,"index":0,"width":W,"height":H}
            for kind,data in (("xml",xml(phase)),("png",png())):
                name=phase+"-00."+kind
                (self.root/name).write_bytes(data)
                item[kind]=name
                item[kind+"_sha256"]=sha(data)
            self.manifest["captures"].append(item)
    def encode(self): return json.dumps(self.manifest,sort_keys=True).encode()
    def execute(self,raw=None,declared=None,apk=APK):
        if raw is None: raw=self.encode()
        (self.root/"capture-manifest.json").write_bytes(raw)
        return subprocess.run([sys.executable,"-I","-B",str(AUDIT),
            "MWD_OFFLINE_CAPTURE_REVIEW_AUTHORIZED","--directory",str(self.root),
            "--manifest-sha256",declared or sha(raw),"--apk-sha256",apk,
            "--signer-sha256",SIGNER],capture_output=True,text=True,timeout=30,
            env={"PATH":os.defpath,"LC_ALL":"C.UTF-8"})
    def reject(self,expected,**kw):
        result=self.execute(**kw)
        self.assertEqual(result.returncode,1,result.stderr)
        self.assertIn("REJECT: "+expected,result.stderr)
        self.assertNotIn("PASS:",result.stdout)
    def mutate(self,i,kind,data,rehash=False):
        entry=self.manifest["captures"][i]
        (self.root/entry[kind]).write_bytes(data)
        if rehash: entry[kind+"_sha256"]=sha(data)
    def test_01_complete_synthetic_bundle(self):
        r=self.execute()
        self.assertEqual(r.returncode,0,r.stderr)
        self.assertIn("PASS: manifest",r.stdout)
        self.assertIn("PENDING:",r.stdout)
    def test_02_wrong_manifest_digest(self):
        self.reject("manifest digest mismatch",declared="c"*64)
    def test_03_wrong_apk(self):
        self.reject("manifest identity or status mismatch",apk="c"*64)
    def test_04_false_acceptance_claim(self):
        self.manifest["independent_acceptance"]=True
        self.reject("manifest identity or status mismatch")
    def test_05_duplicate_json_key(self):
        raw=self.encode()
        self.reject("duplicate JSON key",raw=raw[:-1]+b',"revision":"duplicate"}')
    def test_06_changed_xml(self):
        self.mutate(0,"xml",b"changed")
        self.reject("duplicate or altered evidence")
    def test_07_changed_png(self):
        self.mutate(0,"png",b"changed")
        self.reject("duplicate or altered evidence")
    def test_08_png_crc_even_with_new_digest(self):
        raw=bytearray(png()); raw[29]^=1
        self.mutate(0,"png",bytes(raw),True)
        self.reject("PNG CRC mismatch")
    def test_09_png_geometry(self):
        self.manifest["captures"][0]["width"]=W+1
        self.reject("PNG geometry mismatch")
    def test_10_extra_file(self):
        (self.root/"extra.txt").write_text("synthetic")
        self.reject("unexpected evidence directory entries")
    def test_11_out_of_order(self):
        entries=self.manifest["captures"]
        entries[0],entries[1]=entries[1],entries[0]
        self.reject("missing or out-of-order phases")
    def test_12_wrong_amount_even_with_new_digest(self):
        raw=xml("fraction").replace(b'text="1.01"',b'text="9.99"')
        self.mutate(1,"xml",raw,True)
        self.reject("wrong or unexpected editable amount")

if __name__=="__main__":
    unittest.main(verbosity=2)
