#!/usr/bin/env python3
"""Version 2 draft independent offline integrity review of a completed six-phase capture bundle.
No ADB, network, installation, or financial access. Does not establish provenance,
actual interaction, visual readability, or production acceptance.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import stat
import struct
import zlib

REVISION = "3dba852b7baa502a59d37c95b643fb01465a690d"
REVIEW_BLOB = "584b385a0468c008a5101cc7b2de9a007ac184a7"
PHASES = ("initial", "fraction", "invalid", "recovery", "maximum", "restart")
MANIFEST_KEYS = {"revision", "apk_sha256", "signer_sha256", "review_blob",
                 "status", "captures", "independent_acceptance"}
ENTRY_KEYS = {"phase", "index", "xml", "xml_sha256", "png", "png_sha256",
              "width", "height"}

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def unique_object(pairs):
    result = {}
    for k,v in pairs:
        require(k not in result, "duplicate JSON key")
        result[k] = v
    return result

def read_file(root, name, limit):
    require(re.fullmatch(r"[a-z0-9.-]+", name) and name not in (".",".."), "invalid filename")
    fd = os.open(root / name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as f:
        st = os.fstat(f.fileno())
        require(stat.S_ISREG(st.st_mode) and 0 < st.st_size <= limit, "invalid evidence file")
        data = f.read(limit + 1)
        require(len(data) == st.st_size, "evidence length changed")
    return data, (st.st_dev, st.st_ino)

def check_png(data,w,h):
    """Narrow static Android screenshot profile: RGB/RGBA, 8-bit, noninterlaced.
    Verify the actual compressed scanline stream as well as container integrity.
    Other valid PNG profiles require separate review rather than silent acceptance.
    This is not a visual-content or capture-provenance check.
    """
    require(type(w) is int and type(h) is int and 240 <= w <= 4096 and
            320 <= h <= 4096 and h > w, "unsupported PNG geometry")
    require(33 <= len(data) <= 32*1024*1024 and
            data[:8] == b"\x89PNG\r\n\x1a\n", "invalid PNG signature or size")
    pos, count, seen_idat, closed_idat = 8, 0, False, False
    pieces = []
    stride = None
    while pos < len(data):
        require(pos + 12 <= len(data), "truncated PNG chunk")
        size, kind = struct.unpack(">I4s", data[pos:pos+8])
        end = pos + 12 + size
        require(end <= len(data) and count < 4096, "invalid PNG chunk length")
        require(re.fullmatch(rb"[A-Za-z]{2}[A-Z][A-Za-z]",kind),
                "invalid PNG chunk name")
        body = data[pos+8:pos+8+size]
        crc = struct.unpack(">I", data[end-4:end])[0]
        require(zlib.crc32(kind+body) == crc, "PNG CRC mismatch")
        if count == 0:
            require(kind == b"IHDR" and size == 13, "missing PNG header")
            width,height,depth,color,compression,filter_method,interlace = struct.unpack(">IIBBBBB",body)
            require((width,height) == (w,h), "PNG geometry mismatch")
            require(depth == 8 and color in (2,6) and
                    (compression,filter_method,interlace) == (0,0,0),
                    "unsupported screenshot PNG profile")
            stride = 1 + w*(3 if color == 2 else 4)
        else:
            require(kind != b"IHDR", "duplicate PNG header")
            require(kind not in (b"acTL",b"fcTL",b"fdAT"), "animated PNG not allowed")
            require(kind[0] >= ord("a") or kind in (b"IDAT",b"IEND"),
                    "unsupported critical PNG chunk")
        if kind == b"IDAT":
            require(not closed_idat, "nonconsecutive PNG image data")
            seen_idat = True
            pieces.append(body)
        elif seen_idat:
            closed_idat = True
        if kind == b"IEND":
            require(size == 0 and end == len(data) and seen_idat and stride,
                    "invalid PNG end")
            expected = stride*h
            decoder = zlib.decompressobj()
            try:
                pixels = decoder.decompress(b"".join(pieces), expected+1)
            except zlib.error as exc:
                raise ValueError("invalid PNG compressed scanlines") from exc
            require(len(pixels) == expected and decoder.eof and
                    not decoder.unused_data and not decoder.unconsumed_tail,
                    "PNG decompressed scanline length or stream mismatch")
            require(all(pixels[i] <= 4 for i in range(0,expected,stride)),
                    "invalid PNG scanline filter")
            return
        pos, count = end, count+1
    raise ValueError("missing PNG end")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_OFFLINE_CAPTURE_REVIEW_AUTHORIZED"])
    p.add_argument("--directory", required=True, type=Path)
    for name in ("manifest-sha256","apk-sha256","signer-sha256"):
        p.add_argument("--"+name, required=True)
    a = p.parse_args()
    try:
        require(a.directory.is_absolute() and a.directory.is_dir() and not a.directory.is_symlink(),
                "private evidence directory required")
        for d in (a.manifest_sha256,a.apk_sha256,a.signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", d), "invalid declared digest")
        raw, mid = read_file(a.directory,"capture-manifest.json",256*1024)
        require(sha(raw)==a.manifest_sha256,"manifest digest mismatch")
        m = json.loads(raw, object_pairs_hook=unique_object)
        require(isinstance(m,dict) and set(m)==MANIFEST_KEYS,"unexpected manifest keys")
        require(m["revision"]==REVISION and m["review_blob"]==REVIEW_BLOB and
                m["apk_sha256"]==a.apk_sha256 and m["signer_sha256"]==a.signer_sha256 and
                m["status"]=="STRUCTURAL_INTERACTION_CHECKS_COMPLETE" and
                m["independent_acceptance"] is False,"manifest identity or status mismatch")
        require(isinstance(m["captures"],list) and 6<=len(m["captures"])<=72,"invalid capture count")
        review = Path(__file__).with_name("review-mwd-combined-quote-ui.manual.py")
        require(review.is_file() and not review.is_symlink(),"missing reviewer")
        source = review.read_bytes()
        require(hashlib.sha1(("blob %d\0"%len(source)).encode()+source).hexdigest()==REVIEW_BLOB,
                "reviewer source mismatch")
        contract=runpy.run_path(str(review))
        require(contract["REVISION"]==REVISION,"reviewer revision mismatch")
        groups={phase:[] for phase in PHASES}
        used={mid}
        files={"capture-manifest.json"}
        order=[]
        for item in m["captures"]:
            require(isinstance(item,dict) and set(item)==ENTRY_KEYS,"unexpected capture keys")
            phase=item["phase"]
            require(isinstance(phase,str) and phase in groups,"unknown phase")
            index=item["index"]
            require(type(index) is int and index==len(groups[phase]) and index<12,"invalid capture sequence")
            order.append(PHASES.index(phase))
            w,h=item["width"],item["height"]
            require(type(w) is int and type(h) is int and 240<=w<=4096 and 320<=h<=4096 and h>w,
                    "invalid capture geometry")
            for kind,limit in (("xml",2*1024*1024),("png",32*1024*1024)):
                name=item[kind]
                require(name==("%s-%02d.%s"%(phase,index,kind)) and name not in files,"unexpected capture name")
                data, identity=read_file(a.directory,name,limit)
                require(identity not in used and sha(data)==item[kind+"_sha256"],"duplicate or altered evidence")
                used.add(identity)
                files.add(name)
                if kind=="png":
                    check_png(data,w,h)
            groups[phase].append((str(a.directory/item["xml"]),item["xml_sha256"]))
        require(order==sorted(order) and all(groups.values()),"missing or out-of-order phases")
        require({x.name for x in a.directory.iterdir()}==files,"unexpected evidence directory entries")
        checked=set()
        for phase in PHASES:
            print(phase,"verified structural labels:",contract["review_phase"](phase,groups[phase],checked))
        print("PASS: manifest, all listed capture hashes, PNG chunk and compressed scanline integrity and six-phase XML coverage.")
        print("PENDING: provenance, decoded visual inspection, actual interaction, ANR review and acceptance.")
    except (OSError,ValueError,TypeError,KeyError,struct.error) as exc:
        p.exit(1,"REJECT: "+str(exc)+"\n")

if __name__=="__main__":
    main()
