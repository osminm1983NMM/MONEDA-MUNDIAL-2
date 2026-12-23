#!/usr/bin/env python3
"""Synthetic regression suite for the captured financial UI reviewer only."""
import hashlib
import os
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

if sys.argv[1:] != ["MWD_OFFLINE_SUPPORT_UI_16_AUTHORIZED"]:
    raise SystemExit("Explicit owner authorization required")
api = runpy.run_path(str(Path(__file__).with_name("review-mwd-offlinedemo-support-ui.manual.py")))
inspect = api["inspect_bytes"]
review = api["review_phase"]
read = api["read_capture"]
PACKAGE = api["PACKAGE"]
LABELS = sorted(api["REQUIRED"])

def fixture(labels=None, package=PACKAGE, **overrides):
    root = ET.Element("hierarchy")
    for label in LABELS if labels is None else labels:
        attrs = {"package": package, "class": "android.widget.TextView",
                 "text": label, "password": "false", "clickable": "false",
                 "long-clickable": "false"}
        attrs.update(overrides)
        ET.SubElement(root, "node", attrs)
    return ET.tostring(root, encoding="utf-8")

class Cases(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def capture(self, name, data):
        p = self.root / name
        p.write_bytes(data)
        return str(p), hashlib.sha256(data).hexdigest()

    def test_01_complete_labels(self):
        self.assertEqual(inspect(fixture()), set(LABELS))

    def test_02_scroll_captures_combined(self):
        a = self.capture("top.xml", fixture(LABELS[:6]))
        b = self.capture("bottom.xml", fixture(LABELS[6:]))
        self.assertEqual(review([a,b], set()), 22)

    def test_03_missing_label(self):
        a = self.capture("partial.xml", fixture(LABELS[:-1]))
        with self.assertRaises(ValueError):
            review([a], set())

    def test_04_wrong_financial_value(self):
        with self.assertRaises(ValueError):
            inspect(fixture(["Neto USD (centavos): 1"]))

    def test_05_wrong_package(self):
        with self.assertRaises(ValueError):
            inspect(fixture(package="com.monedamundial.app.reconcilelab"))

    def test_06_blocked_screen(self):
        with self.assertRaises(ValueError):
            inspect(fixture(["DEMO BLOQUEADA — revisión técnica pendiente"]))

    def test_07_clickable_element(self):
        with self.assertRaises(ValueError):
            inspect(fixture(clickable="true"))

    def test_08_long_clickable_element(self):
        with self.assertRaises(ValueError):
            inspect(fixture(**{"long-clickable": "true"}))

    def test_09_sensitive_or_interactive_class(self):
        for klass in ("EditText", "Button", "CheckBox", "Switch", "RadioButton"):
            with self.subTest(klass=klass), self.assertRaises(ValueError):
                inspect(fixture(**{"class": "android.widget."+klass}))
        with self.assertRaises(ValueError):
            inspect(fixture(password="true"))

    def test_10_malformed_and_doctype(self):
        for data in (b"<hierarchy>", b"<!DOCTYPE hierarchy>"+fixture()):
            with self.subTest(data=data[:20]), self.assertRaises((ValueError, ET.ParseError)):
                inspect(data)

    def test_11_incorrect_hash(self):
        path, _ = self.capture("hash.xml", fixture())
        with self.assertRaises(ValueError):
            read(Path(path), "0"*64)

    def test_12_symlink_capture(self):
        path, digest = self.capture("original.xml", fixture())
        link = self.root / "link.xml"
        link.symlink_to(path)
        with self.assertRaises(OSError):
            read(link, digest)

    def test_13_reused_inode_across_phases(self):
        path, digest = self.capture("start.xml", fixture())
        alias = self.root / "restart.xml"
        os.link(path, alias)
        used = set()
        self.assertEqual(review([(path,digest)], used), 22)
        with self.assertRaises(ValueError):
            review([(str(alias),digest)], used)

    def test_14_separate_complete_phases(self):
        a = self.capture("initial.xml", fixture())
        b = self.capture("restart.xml", fixture())
        used = set()
        self.assertEqual(review([a], used), 22)
        self.assertEqual(review([b], used), 22)

    def test_15_old_screen_without_support_card_rejected(self):
        extra = {"Seguimiento de remesa ficticia", "DEMO — NO ES COMPROBANTE DE PAGO",
                 "Estado: Reembolso simulado", "Revisión: Historial ficticio coincide",
                 "Principal USD (centavos): 10000", "Comisión USD (centavos): 200",
                 "Total USD (centavos): 10200", "Destino HNL (centavos): 250000",
                 "Incidencias de orden: 0"}
        self.assertEqual(len(extra), 9)
        self.assertTrue(extra.issubset(LABELS))
        old = self.capture("old.xml", fixture([x for x in LABELS if x not in extra]))
        with self.assertRaises(ValueError):
            review([old], set())

    def test_16_support_card_values_cannot_be_changed(self):
        for original, wrong in (
            ("Comisión USD (centavos): 200", "Comisión USD (centavos): 201"),
            ("Total USD (centavos): 10200", "Total USD (centavos): 10000"),
            ("Estado: Reembolso simulado", "Estado: Pago confirmado"),
            ("Incidencias de orden: 0", "Incidencias de orden: 1"),
        ):
            with self.subTest(original=original), self.assertRaises(ValueError):
                inspect(fixture([wrong if x == original else x for x in LABELS]))

if __name__ == "__main__":
    result = unittest.TextTestRunner(verbosity=2).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(Cases))
    if not result.wasSuccessful() or result.testsRun != 16:
        raise SystemExit(1)
    print("PASS 16 synthetic UI reviewer cases only; no emulator or runtime acceptance.")
