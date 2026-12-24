#!/usr/bin/env python3
"""Eight synthetic PNG scanline cases. Draft; run only under separate approval."""
import hashlib
from pathlib import Path
import runpy
import struct
import unittest
import zlib

SOURCE = Path(__file__).resolve().with_name("audit-mwd-combined-capture-bundle-v2.manual.py")
data = SOURCE.read_bytes()
if hashlib.sha1(("blob %d\0"%len(data)).encode()+data).hexdigest() != "26cade28714b6170ca7a5ff38db889b41b12c2a5":
    raise SystemExit("Frozen auditor source mismatch")
check = runpy.run_path(str(SOURCE))["check_png"]
W,H=240,320
def chunk(kind, body):
    return struct.pack(">I",len(body))+kind+body+struct.pack(">I",zlib.crc32(kind+body))
def image(parts,color=2):
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",W,H,8,color,0,0,0))+
            b"".join(chunk(k,v) for k,v in parts)+chunk(b"IEND",b""))
def raw(channels=3,filter_type=0):
    return (bytes([filter_type])+bytes(W*channels))*H
class ScanlineCases(unittest.TestCase):
    def test_01_rgb(self):
        check(image([(b"IDAT",zlib.compress(raw()))]),W,H)
    def test_02_rgba_split(self):
        d=zlib.compress(raw(4))
        check(image([(b"IDAT",d[:10]),(b"IDAT",d[10:])],6),W,H)
    def test_03_bad_deflate_with_valid_crc(self):
        with self.assertRaisesRegex(ValueError,"invalid PNG compressed scanlines"):
            check(image([(b"IDAT",b"bad compressed data")]),W,H)
    def test_04_oversized_stream(self):
        with self.assertRaisesRegex(ValueError,"scanline length or stream mismatch"):
            check(image([(b"IDAT",zlib.compress(raw()+b"x"))]),W,H)
    def test_05_trailing_stream(self):
        with self.assertRaisesRegex(ValueError,"scanline length or stream mismatch"):
            check(image([(b"IDAT",zlib.compress(raw())+zlib.compress(b"x"))]),W,H)
    def test_06_invalid_filter(self):
        with self.assertRaisesRegex(ValueError,"invalid PNG scanline filter"):
            check(image([(b"IDAT",zlib.compress(raw(filter_type=5)))]),W,H)
    def test_07_animation(self):
        with self.assertRaisesRegex(ValueError,"animated PNG not allowed"):
            check(image([(b"acTL",struct.pack(">II",1,0)),(b"IDAT",zlib.compress(raw()))]),W,H)
    def test_08_nonconsecutive_idat(self):
        d=zlib.compress(raw())
        with self.assertRaisesRegex(ValueError,"nonconsecutive PNG image data"):
            check(image([(b"IDAT",d[:10]),(b"tEXt",b"Key\0Value"),(b"IDAT",d[10:])]),W,H)
if __name__=="__main__":
    unittest.main(verbosity=2)
