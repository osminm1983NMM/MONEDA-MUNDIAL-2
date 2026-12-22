#!/usr/bin/env python3
"""Manual synthetic ABI parser regression; no SDK, network or real APK.
Run only with authorization: python3 -I -B scripts/proposals/android-abi-gate.manual.test.py MWD_ABI_SYNTHETIC_AUTHORIZED
"""
import pathlib
import runpy
import stat
import sys
import tempfile
import unittest
import warnings
import zipfile

CHECK = runpy.run_path(str(pathlib.Path(__file__).resolve().with_name(
    "inspect-reconcilelab-apk.py")))["verify_native_abis"]


def header(machine, elf_class=2, kind=3):
    data = bytearray(64)
    data[:7] = bytes((127, 69, 76, 70, elf_class, 1, 1))
    data[16:18] = kind.to_bytes(2, "little")
    data[18:20] = machine.to_bytes(2, "little")
    return bytes(data)


ARM = "lib/arm64-v8a/libfixture.so"
X86 = "lib/x86_64/libfixture.so"
VALID = [(ARM, header(183)), (X86, header(62))]


class NativeABI(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.file = pathlib.Path(temp.name) / "synthetic.zip"

    def archive(self, entries):
        with warnings.catch_warnings():
            warnings.filterwarnings("ignore", message="Duplicate name:")
            with zipfile.ZipFile(self.file, "w") as out:
                for name, payload in entries:
                    out.writestr(name, payload)

    def reject(self, entries, reason):
        self.archive(entries)
        with self.assertRaisesRegex(ValueError, reason):
            CHECK(self.file)

    def test_both_required_abis(self):
        self.archive(VALID)
        CHECK(self.file)

    def test_missing_arm(self):
        self.reject(VALID[1:], "missing required native ABI: arm64-v8a")

    def test_missing_x86(self):
        self.reject(VALID[:1], "missing required native ABI: x86_64")

    def test_fake_path(self):
        self.reject([(ARM + ".txt", header(183)), VALID[1]], "missing required native ABI")

    def test_wrong_machine(self):
        self.reject([(ARM, header(62)), VALID[1]], "machine mismatch")

    def test_wrong_elf_class(self):
        self.reject([(ARM, header(183, elf_class=1)), VALID[1]], "expected ELF64")

    def test_wrong_elf_type(self):
        self.reject([(ARM, header(183, kind=2)), VALID[1]], "type or machine mismatch")

    def test_short_header(self):
        self.reject([(ARM, b"short"), VALID[1]], "invalid native library size")

    def test_duplicate_library(self):
        self.reject(VALID + [VALID[0]], "duplicate native library path")

    def test_symlink_library(self):
        info = zipfile.ZipInfo(ARM)
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.reject([(info, header(183)), VALID[1]], "not a regular file")

    def test_invalid_archive(self):
        self.file.write_bytes(b"not a zip archive")
        with self.assertRaises(zipfile.BadZipFile):
            CHECK(self.file)


if __name__ == "__main__":
    if sys.argv[1:] != ["MWD_ABI_SYNTHETIC_AUTHORIZED"]:
        raise SystemExit("Manual authorization required; no tests executed.")
    unittest.main(argv=[sys.argv[0]], verbosity=2)
