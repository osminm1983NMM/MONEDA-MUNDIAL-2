#!/usr/bin/env python3
"""Synthetic regression proposal for the offline UI capture parser.

Manual only; no ADB, network, app, credentials or database. These fixtures
exercise parser behavior, not genuine emulator or financial acceptance.
Run only after explicit authorization:
    python3 -I -B scripts/proposals/offline-ui-review.manual.test.py MWD_OFFLINE_UI_TESTS_AUTHORIZED
"""
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import sys
import unittest
import xml.etree.ElementTree as ET

PARSER = Path(__file__).with_name("review-reconcilelab-offline-ui.py")
spec = importlib.util.spec_from_file_location("mwd_offline_ui_review", PARSER)
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)
LABELS = (
    "MONEDA MUNDIAL",
    "DEMO • Candidata independiente",
    "CONEXIÓN DESACTIVADA",
    "Pendiente de validación técnica y autorización del entorno de pruebas. No se ejecutarán operaciones financieras.",
)

def hierarchy():
    root = ET.Element("hierarchy")
    for label in LABELS:
        ET.SubElement(root, "node", {
            "package": "com.monedamundial.app.reconcilelab",
            "class": "android.widget.TextView", "text": label,
            "password": "false", "clickable": "false", "long-clickable": "false",
        })
    return root

def encode(root):
    return ET.tostring(root, encoding="utf-8")

class OfflineUIReviewTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "capture.xml"

    def inspect(self, data, expected=None):
        self.path.write_bytes(data)
        return review.inspect(self.path, expected or hashlib.sha256(data).hexdigest())

    def test_valid_offline_notice(self):
        self.assertEqual(self.inspect(encode(hierarchy())), 4)

    def test_digest_mismatch(self):
        with self.assertRaises(ValueError):
            self.inspect(encode(hierarchy()), "0" * 64)

    def test_each_required_label_missing(self):
        for index, label in enumerate(LABELS):
            with self.subTest(label=label):
                root = hierarchy()
                root.remove(root[index])
                with self.assertRaises(ValueError):
                    self.inspect(encode(root))

    def test_financial_and_private_content_rejected(self):
        for text in ("Saldo disponible ficticio", "Confirmar transferencia",
                     "Coin ↔ Digital", "prueba@example.invalid", "Unexpected text"):
            with self.subTest(text=text):
                root = hierarchy()
                root[0].set("content-desc", text)
                with self.assertRaises(ValueError):
                    self.inspect(encode(root))

    def test_interactive_or_credential_node_rejected(self):
        for key, value in (("clickable", "true"), ("long-clickable", "true"),
                           ("password", "true"), ("class", "android.widget.EditText")):
            with self.subTest(attribute=key):
                root = hierarchy()
                root[0].set(key, value)
                with self.assertRaises(ValueError):
                    self.inspect(encode(root))

    def test_missing_clickability_metadata_rejected(self):
        root = hierarchy()
        del root[0].attrib["clickable"]
        with self.assertRaises(ValueError):
            self.inspect(encode(root))

    def test_wrong_package_rejected(self):
        root = hierarchy()
        for node in root:
            node.set("package", "com.example.other")
        with self.assertRaises(ValueError):
            self.inspect(encode(root))

    def test_unexpected_root_rejected(self):
        root = hierarchy()
        root.tag = "not-hierarchy"
        with self.assertRaises(ValueError):
            self.inspect(encode(root))

    def test_doctype_and_entity_rejected(self):
        data = b'<!DOCTYPE hierarchy [<!ENTITY sample "test">]>' + encode(hierarchy())
        with self.assertRaises(ValueError):
            self.inspect(data)

    def test_malformed_xml_rejected(self):
        with self.assertRaises(ET.ParseError):
            self.inspect(b"<hierarchy>")

    def test_empty_and_oversized_capture_rejected(self):
        for data in (b"", b"x" * (review.LIMIT + 1)):
            with self.subTest(length=len(data)):
                with self.assertRaises(ValueError):
                    self.inspect(data)

    def test_symbolic_link_rejected(self):
        data = encode(hierarchy())
        target = self.path.with_name("target.xml")
        target.write_bytes(data)
        self.path.symlink_to(target)
        with self.assertRaises(OSError):
            review.inspect(self.path, hashlib.sha256(data).hexdigest())

if __name__ == "__main__":
    if sys.argv[1:] != ["MWD_OFFLINE_UI_TESTS_AUTHORIZED"]:
        raise SystemExit("Manual test authorization required; no test executed.")
    unittest.main(argv=[sys.argv[0]], verbosity=2)
