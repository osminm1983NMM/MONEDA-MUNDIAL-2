#!/usr/bin/env python3
"""Manual internal build gate for independently approved 151-check evidence.
No installation or publication. Use a disposable VM without project credentials.
The legacy 137-check builder remains unchanged; this entrypoint adds the 14 checks.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import runpy
import stat
import subprocess
import tempfile

BASE = "6928aeb7f591bfa5a11578928a36b6cbc5c84111"
PINS = {
    "scripts/proposals/build-after-137.manual.py": "e781fe130fa6df6b32f78ac24bb0932f397544d1",
    "scripts/proposals/run-full-151-synthetic-preflight.manual.sh": "ee21f96a7ed85d860add9c4c766ae9da9d2d7247",
    "scripts/proposals/run-android-14-regressions.manual.sh": "3c7b2e2b9986cf3b3d2181f88755d7b90515bd99",
}
ADDITIONAL = ("scope.txt", "python-version.txt", "regressions.log", "result.txt")
TOP = ("scope.txt", "additional/SHA256SUMS", "integrated/SHA256SUMS", "result.txt")
TOP_PASS = b"PASS: 151 synthetic checks (137 integrated plus 14 additional) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance.\n"
ADDITIONAL_PASS = b"PASS: 14 additional synthetic evidence-gate regressions only. No build, emulator, hosted service or real-money acceptance.\n"
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def read_file(fd, name, limit=16*1024*1024):
    with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                           dir_fd=fd), "rb") as handle:
        before = os.fstat(handle.fileno())
        require(stat.S_ISREG(before.st_mode) and 0 < before.st_size <= limit,
                "invalid evidence file: " + name)
        data = handle.read(limit+1)
        after = os.fstat(handle.fileno())
        require(len(data)==before.st_size==after.st_size and
                before.st_mtime_ns==after.st_mtime_ns and before.st_ctime_ns==after.st_ctime_ns,
                "changed evidence file: " + name)
        return data

def verify_manifest(files, prefix, names):
    expected = "".join(sha(files[prefix+n])+"  "+n+"\n" for n in names).encode("ascii")
    require(files[prefix+"SHA256SUMS"]==expected, "manifest mismatch: "+prefix)

def snapshot(source, target, revision, approved, legacy):
    files = {}
    root = os.open(source, DIR_FLAGS)
    try:
        require(set(os.listdir(root))=={"scope.txt","result.txt","SHA256SUMS","additional","integrated"},
                "unexpected top-level evidence entries")
        for n in ("scope.txt","result.txt","SHA256SUMS"):
            files[n] = read_file(root,n,8192)
        require(sha(files["SHA256SUMS"])==approved,"unapproved 151-check manifest")
        for directory, names in (("additional",ADDITIONAL),("integrated",("scope.txt","result.txt"))):
            child = os.open(directory,DIR_FLAGS,dir_fd=root)
            try:
                expected=set(names)|{"SHA256SUMS"}
                if directory=="integrated":
                    expected|={"android","financial"}
                require(set(os.listdir(child))==expected,"unexpected entries: "+directory)
                for n in (*names,"SHA256SUMS"):
                    files[directory+"/"+n]=read_file(child,n)
                if directory=="integrated":
                    for sub, members in (("android",legacy["ANDROID"]),("financial",legacy["FINANCIAL"])):
                        fd=os.open(sub,DIR_FLAGS,dir_fd=child)
                        try:
                            require(set(os.listdir(fd))==set(members)|{"SHA256SUMS"},"unexpected integrated entries: "+sub)
                            for n in (*members,"SHA256SUMS"):
                                files["integrated/"+sub+"/"+n]=read_file(fd,n)
                        finally:
                            os.close(fd)
            finally:
                os.close(child)
    finally:
        os.close(root)
    verify_manifest(files,"",TOP)
    verify_manifest(files,"additional/",ADDITIONAL)
    verify_manifest(files,"integrated/",legacy["TOP"])
    verify_manifest(files,"integrated/android/",legacy["ANDROID"])
    verify_manifest(files,"integrated/financial/",legacy["FINANCIAL"])
    require(files["result.txt"]==TOP_PASS and files["additional/result.txt"]==ADDITIONAL_PASS,
            "missing exact passing result")
    scope=files["scope.txt"].decode().splitlines()
    require(len(scope)==4 and scope[0]=="checkout="+revision and
            scope[3]=="scope=151_synthetic_checks_and_accounting_rehearsal_only","wrong revision or scope")
    require(re.fullmatch(r"node_image=sha256:[0-9a-f]{64}",scope[1]) and
            re.fullmatch(r"postgres_image=sha256:[0-9a-f]{64}",scope[2]) and
            scope[1].split("=",1)[1]!=scope[2].split("=",1)[1],"invalid image identities")
    require(files["integrated/scope.txt"].decode().splitlines()==[*scope[:3],"scope=synthetic_only"],
            "integrated scope mismatch")
    require(files["additional/scope.txt"].decode().splitlines()==[
            "checkout="+revision,"scope=14_synthetic_full_evidence_gate_regressions_only",
            "builder_blob=e781fe130fa6df6b32f78ac24bb0932f397544d1",
            "test_blob=af68cfa654b80c092dbf47cd6593e592fc5447d3"],"additional scope mismatch")
    lines=files["additional/regressions.log"].decode().splitlines()
    summaries=[line for line in lines if re.match(r"^Ran [0-9]+ tests? in ",line)]
    require(len(summaries)==1 and re.fullmatch(r"Ran 14 tests in [0-9]+(?:\.[0-9]+)?s",summaries[0])
            and lines[-1:]==["OK"] and lines.count("OK")==1,"invalid additional regression summary")
    # Private copy, validated again by the existing 137 gate before building.
    for name,data in files.items():
        path=target/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)
    integrated_digest=sha(files["integrated/SHA256SUMS"])
    with tempfile.TemporaryDirectory() as check:
        legacy["snapshot"](target/"integrated",Path(check),revision,integrated_digest)
    return integrated_digest

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization",choices=["MWD_BUILD_AFTER_151_AUTHORIZED"])
    parser.add_argument("revision")
    parser.add_argument("output",type=Path)
    parser.add_argument("evidence",type=Path)
    parser.add_argument("approved_manifest")
    args=parser.parse_args()
    try:
        require(re.fullmatch(r"[0-9a-f]{40}",args.revision),"invalid revision")
        require(re.fullmatch(r"[0-9a-f]{64}",args.approved_manifest),"invalid independently approved digest")
        os.environ["GIT_NO_LAZY_FETCH"]="1"
        def git(*parts):
            return subprocess.check_output(["git",*parts],text=True).strip()
        root=Path(git("rev-parse","--show-toplevel"))
        os.chdir(root)
        def clean_checkout():
            require(git("rev-parse","HEAD")==args.revision and
                    not git("status","--porcelain","--untracked-files=all"),"checkout must be clean and exact")
            for name,expected in PINS.items():
                require(Path(name).is_file() and not Path(name).is_symlink() and
                        git("rev-parse",args.revision+":"+name)==expected and
                        git("hash-object",name)==expected,"unexpected script: "+name)
        clean_checkout()
        subprocess.run(["git","merge-base","--is-ancestor",BASE,args.revision],check=True)
        source=args.evidence.absolute()
        output=args.output.resolve()
        require(source.resolve()!=root and root not in source.resolve().parents,"evidence must be outside repository")
        require(output!=root and root not in output.parents and output!=source.resolve() and
                source.resolve() not in output.parents and not args.output.is_symlink() and
                not output.exists(),"new output outside repository and evidence required")
        os.umask(0o077)
        legacy=runpy.run_path(str(root/"scripts/proposals/build-after-137.manual.py"))
        with tempfile.TemporaryDirectory(prefix=".mwd-151-",dir=output.parent) as tmp:
            stage=Path(tmp)/"internal"
            stage.mkdir()
            full=stage/"evidence-151"
            full.mkdir()
            digest=snapshot(source,full,args.revision,args.approved_manifest,legacy)
            clean_checkout()
            subprocess.run(["python3","-I","-B","scripts/proposals/build-after-137.manual.py",
                            "MWD_BUILD_AFTER_137_AUTHORIZED",args.revision,str(stage/"build-137"),
                            str(full/"integrated"),digest],check=True)
            clean_checkout()
            with tempfile.TemporaryDirectory() as check:
                require(snapshot(full,Path(check),args.revision,args.approved_manifest,legacy)==digest,
                        "evidence changed during build")
            (stage/"approved-151-manifest.sha256").write_text(args.approved_manifest+"\n")
            (stage/"approved-137-manifest.sha256").write_text(digest+"\n")
            (stage/"STATUS.txt").write_text("INTERNAL ONLY: HTTPS, binary inspection, emulator and physical acceptance pending.\n")
            subprocess.run(["mv","-T","--no-clobber",str(stage),str(output)],check=True)
            require(not stage.exists(),"output collision")
        print("Internal build package only; no distribution approval.")
    except (OSError,ValueError,subprocess.SubprocessError) as exc:
        parser.exit(1,"REJECT BUILD: "+str(exc)+"\n")

if __name__=="__main__":
    main()
