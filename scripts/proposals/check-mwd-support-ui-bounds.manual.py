#!/usr/bin/env python3
"""Draft, unexecuted; synthetic XML only, never accesses an emulator or network."""
import hashlib
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

if sys.argv[1:] != ["MWD_SUPPORT_UI_BOUNDS_AUTHORIZED"]:
    raise SystemExit("Explicit owner authorization required")
api = runpy.run_path(str(Path(__file__).with_name("review-mwd-offlinedemo-support-ui.manual.py")))
inspect = api["inspect_bytes"]
review = api["review_phase"]
labels = sorted(api["REQUIRED"])

def fixture(bounds="[10,10][200,40]", visible=None):
    root = ET.Element("hierarchy")
    for label in labels:
        attrs = {"package": api["PACKAGE"], "class": "android.widget.TextView",
                 "text": label, "password": "false", "clickable": "false",
                 "long-clickable": "false"}
        if bounds is not None:
            attrs["bounds"] = bounds
        if visible is not None:
            attrs["visible-to-user"] = visible
        ET.SubElement(root, "node", attrs)
    return ET.tostring(root, encoding="utf-8")

class BoundsChecks(unittest.TestCase):
    def test_01_nonempty_bounds(self):
        self.assertEqual(inspect(fixture(), require_bounds=True), set(labels))

    def test_02_missing_bounds(self):
        with self.assertRaises(ValueError):
            inspect(fixture(None), require_bounds=True)

    def test_03_empty_or_inverted_bounds(self):
        for bounds in ("[10,10][10,40]", "[10,10][200,10]", "[10,10][9,40]"):
            with self.subTest(bounds=bounds), self.assertRaises(ValueError):
                inspect(fixture(bounds), require_bounds=True)

    def test_04_invalid_bounds(self):
        for bounds in ("[0,0][1,2]extra", "[-1,0][2,2]", "[0,0][999999,2]"):
            with self.subTest(bounds=bounds), self.assertRaises(ValueError):
                inspect(fixture(bounds), require_bounds=True)

    def test_05_invisible_label(self):
        with self.assertRaises(ValueError):
            inspect(fixture(visible="false"), require_bounds=True)

    def test_06_strict_phase_rejects_missing_bounds(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "capture.xml"
            data = fixture(None)
            path.write_bytes(data)
            specs = [(str(path), hashlib.sha256(data).hexdigest())]
            with self.assertRaises(ValueError):
                review(specs, set(), require_bounds=True)

if __name__ == "__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(BoundsChecks))
    if not result.wasSuccessful() or result.testsRun != 6:
        raise SystemExit(1)
    print("PASS: six synthetic bounds checks only; not runtime acceptance.")
