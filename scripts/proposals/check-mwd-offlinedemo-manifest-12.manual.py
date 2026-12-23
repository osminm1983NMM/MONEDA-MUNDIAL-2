#!/usr/bin/env python3
"""Synthetic manifest inspector regressions; no APK, device or network."""
import sys
import runpy
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

if sys.argv[1:] != ["MWD_OFFLINE_MANIFEST_12_AUTHORIZED"]:
    raise SystemExit("Explicit owner authorization required")
inspect = runpy.run_path(str(Path(__file__).with_name(
    "inspect-mwd-offlinedemo-manifest.manual.py")))["inspect_manifest"]
NS = "{http://schemas.android.com/apk/res/android}"
PACKAGE = "com.monedamundial.app.offlinedemo"

def fixture(package=PACKAGE, version="2.0.0", backup="false", debug="false",
            test_only="false", permissions=(), split=None):
    root = ET.Element("manifest", {"package": package, NS+"versionName": version})
    if split is not None:
        root.set("split", split)
    for tag, name in permissions:
        ET.SubElement(root, tag, {NS+"name": name})
    ET.SubElement(root, "application", {NS+"allowBackup": backup,
        NS+"debuggable": debug, NS+"testOnly": test_only})
    return ET.tostring(root, encoding="utf-8")

class Cases(unittest.TestCase):
    def reject(self, data, allowed=None):
        with self.assertRaises((ValueError, ET.ParseError)):
            inspect(data, set() if allowed is None else allowed)

    def test_01_valid_empty_permissions(self):
        self.assertEqual(inspect(fixture(), set()), [])
    def test_02_wrong_package(self):
        self.reject(fixture(package="com.monedamundial.app.reconcilelab"))
    def test_03_wrong_version(self):
        self.reject(fixture(version="1.0.0"))
    def test_04_backup_enabled(self):
        self.reject(fixture(backup="true"))
    def test_05_debuggable(self):
        self.reject(fixture(debug="true"))
    def test_06_test_only(self):
        self.reject(fixture(test_only="true"))
    def test_07_split(self):
        self.reject(fixture(split="config.x86_64"))
    def test_08_internet_in_allowlist_still_blocked(self):
        p = "android.permission.INTERNET"
        self.reject(fixture(permissions=[("uses-permission", p)]), {p})
    def test_09_sdk_specific_blocked_permissions(self):
        for p in ("ACCESS_NETWORK_STATE", "CAMERA", "RECORD_AUDIO", "ACCESS_FINE_LOCATION",
                  "USE_BIOMETRIC", "USE_FINGERPRINT"):
            with self.subTest(permission=p):
                name = "android.permission."+p
                self.reject(fixture(permissions=[("uses-permission-sdk-23", name)]), {name})
    def test_10_allowlist_exact_match(self):
        p = "android.permission.VIBRATE"
        data = fixture(permissions=[("uses-permission", p)])
        self.reject(data)
        self.assertEqual(inspect(data, {p}), [p])
    def test_11_xml_doctype_and_malformed(self):
        self.reject(b"<!DOCTYPE manifest>"+fixture())
        self.reject(b"<manifest>")
    def test_12_unknown_permission_element(self):
        self.reject(fixture(permissions=[("uses-permission-unknown", "android.permission.VIBRATE")]))

if __name__ == "__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(Cases))
    if not result.wasSuccessful() or result.testsRun != 12:
        raise SystemExit(1)
    print("PASS 12 synthetic manifest cases only; no APK or runtime acceptance.")
