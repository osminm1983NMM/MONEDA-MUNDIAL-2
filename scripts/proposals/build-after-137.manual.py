#!/usr/bin/env python3
"""Manual internal build entrypoint requiring independent approval of all 137 tests.
Use a disposable build VM, no project credentials. Does not install or publish.
Legacy build scripts are retained for historical evidence; this entrypoint is
required by the proposed ABI-aware delivery procedure.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile

TOP = ("scope.txt", "android/SHA256SUMS", "financial/SHA256SUMS", "result.txt")
ANDROID = ("scope.txt", "python-version.txt", "evidence-parser.log",
           "package-parser.log", "offline-ui-parser.log", "abi-parser.log", "result.txt")
FINANCIAL = ("scope.txt", "javascript.log", "accounting.log", "result.txt")
TOP_PASS = "PASS: combined synthetic preflight only (64 Python methods, 73 JavaScript tests and isolated accounting rehearsal). No APK, connected server or real-money acceptance.\n"
ANDROID_PASS = "PASS: 64 synthetic parser regression methods only. No APK, build, emulator, financial service or hosted validation.\n"
FINANCIAL_PASS = "PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified.\n"
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def read_file(fd, name, limit=16*1024*1024):
    with os.fdopen(os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                           dir_fd=fd), "rb") as handle:
        info = os.fstat(handle.fileno())
        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= limit,
                "invalid evidence file: " + name)
        data = handle.read(limit+1)
        require(len(data) == info.st_size, "changed evidence file: " + name)
        return data

def snapshot(source, target, revision, approved):
    files = {}
    root = os.open(source, DIR_FLAGS)
    try:
        require(set(os.listdir(root)) == {"scope.txt", "result.txt", "SHA256SUMS", "android", "financial"},
                "unexpected top-level evidence entries")
        for name in ("scope.txt", "result.txt", "SHA256SUMS"):
            files[name] = read_file(root, name)
        for directory, expected in (("android", ANDROID), ("financial", FINANCIAL)):
            child = os.open(directory, DIR_FLAGS, dir_fd=root)
            try:
                require(set(os.listdir(child)) == set(expected) | {"SHA256SUMS"},
                        "unexpected child evidence entries: " + directory)
                for name in (*expected, "SHA256SUMS"):
                    files[directory+"/"+name] = read_file(child, name)
            finally:
                os.close(child)
    finally:
        os.close(root)
    require(sha(files["SHA256SUMS"]) == approved, "unapproved full evidence manifest")
    for prefix, names in (("", TOP), ("android/", ANDROID), ("financial/", FINANCIAL)):
        expected = "".join(sha(files[prefix+n])+"  "+n+"\n" for n in names).encode("ascii")
        require(files[prefix+"SHA256SUMS"] == expected, "checksum mismatch: "+prefix)
    for prefix, result in (("", TOP_PASS), ("android/", ANDROID_PASS), ("financial/", FINANCIAL_PASS)):
        require(files[prefix+"result.txt"] == result.encode(), "missing exact passing result: "+prefix)
    scope = files["scope.txt"].decode().splitlines()
    require(len(scope)==4 and scope[0]=="checkout="+revision and scope[3]=="scope=synthetic_only",
            "top-level revision/scope mismatch")
    require(re.fullmatch(r"node_image=sha256:[0-9a-f]{64}", scope[1]) and
            re.fullmatch(r"postgres_image=sha256:[0-9a-f]{64}", scope[2]) and
            scope[1].split("=",1)[1] != scope[2].split("=",1)[1], "invalid image identity")
    require(files["android/scope.txt"].decode().splitlines() ==
            ["checkout="+revision, "scope=synthetic_android_parsers_only"], "Android scope mismatch")
    require(files["financial/scope.txt"].decode().splitlines() ==
            ["checkout="+revision, "javascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a", *scope[1:3]],
            "financial scope mismatch")
    for log,count in (("evidence-parser.log",18),("package-parser.log",23),
                      ("offline-ui-parser.log",12),("abi-parser.log",11)):
        lines = files["android/"+log].decode().splitlines()
        summaries = [line for line in lines if re.match(r"^Ran [0-9]+ tests? in ",line)]
        require(len(summaries)==1 and re.fullmatch(rf"Ran {count} tests in [0-9]+(?:\.[0-9]+)?s",summaries[0])
                and lines[-1:] == ["OK"] and lines.count("OK")==1, "invalid Android summary: "+log)
    for name,data in files.items():
        path=target/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)
    return sha(files["financial/SHA256SUMS"])

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization",choices=["MWD_BUILD_AFTER_137_AUTHORIZED"])
    parser.add_argument("revision")
    parser.add_argument("output",type=Path)
    parser.add_argument("evidence",type=Path)
    parser.add_argument("approved_full_manifest")
    args=parser.parse_args()
    try:
        require(re.fullmatch(r"[0-9a-f]{40}",args.revision),"invalid revision")
        require(re.fullmatch(r"[0-9a-f]{64}",args.approved_full_manifest),"invalid approved digest")
        os.environ["GIT_NO_LAZY_FETCH"]="1"
        def git(*parts):
            return subprocess.check_output(["git",*parts],text=True).strip()
        root=Path(git("rev-parse","--show-toplevel"))
        os.chdir(root)
        require(git("rev-parse","HEAD")==args.revision and not git("status","--porcelain","--untracked-files=all"),
                "checkout must be clean and exact")
        subprocess.run(["git","merge-base","--is-ancestor","c8de4baafc0a367b3ee3b46f12e71d09c9b8f435",args.revision],check=True)
        for name,expected in (
            ("scripts/proposals/build-reconcilelab-android.manual.sh","edb19f46db96bfb454a6e50cf350a97128239589"),
            ("scripts/proposals/run-full-137-synthetic-preflight.manual.sh","95edcb878d18a76124cd27a59cd0654a1b23b971"),
            ("scripts/proposals/inspect-reconcilelab-apk.py","d0ed2bdd2d1a57391404a2517e14a310444ffec1")):
            require(not Path(name).is_symlink() and git("rev-parse",args.revision+":"+name)==expected
                    and git("hash-object",name)==expected,"unexpected script: "+name)
        output=args.output.resolve()
        require(output!=root and root not in output.parents and not args.output.is_symlink() and not output.exists(),
                "new output directory outside repository required")
        source=args.evidence.absolute()
        require(root not in source.resolve().parents and source.resolve()!=root,"evidence must be outside repository")
        os.umask(0o077)
        # Keep the previous inner package format intact, alongside full reviewed evidence.
        with tempfile.TemporaryDirectory(prefix=".mwd-137-",dir=output.parent) as tmp:
            stage=Path(tmp)/"internal"
            stage.mkdir()
            full=stage/"full-synthetic-evidence"
            full.mkdir()
            financial_digest=snapshot(source,full,args.revision,args.approved_full_manifest)
            (stage/"approved-full-manifest.sha256").write_text(args.approved_full_manifest+"\n")
            subprocess.run(["bash","scripts/proposals/build-reconcilelab-android.manual.sh",
                            "MWD_ANDROID_BUILD_AUTHORIZED",args.revision,str(stage/"package"),
                            str(full/"financial"),financial_digest],check=True)
            # Revalidate the retained evidence after the inner build.
            with tempfile.TemporaryDirectory() as check:
                require(snapshot(full,Path(check),args.revision,args.approved_full_manifest)==financial_digest,
                        "evidence changed during build")
            (stage/"STATUS.txt").write_text("INTERNAL ONLY: binary inspection and emulator acceptance pending.\n")
            subprocess.run(["mv","-T","--no-clobber",str(stage),str(output)],check=True)
            require(not stage.exists(),"output collision")
        print("Internal package prepared; separate binary, emulator and physical acceptance pending.")
    except (OSError,ValueError,subprocess.SubprocessError) as exc:
        parser.exit(1,"REJECT BUILD: "+str(exc)+"\n")

if __name__=="__main__":
    main()
