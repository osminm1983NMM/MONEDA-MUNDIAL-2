#!/usr/bin/env python3
"""Synthetic UI inspector regression cases; explicit authorization required."""
import sys
import runpy
import tempfile
from pathlib import Path
import xml.etree.ElementTree as ET
import unittest
if sys.argv[1:] != ["MWD_UI_10_AUTHORIZED"]:
    raise SystemExit("authorization required")
inspect=runpy.run_path(str(Path(__file__).with_name("inspect-reconcilelab-offline-ui.manual.py")))["inspect"]
PACKAGE="com.monedamundial.app.reconcilelab"
LABELS=["MONEDA MUNDIAL","DEMO • Candidata independiente","CONEXIÓN DESACTIVADA","Pendiente de validación técnica y autorización del entorno de pruebas. No se ejecutarán operaciones financieras."]
def fixture(labels=LABELS,package=PACKAGE,extra=None):
    root=ET.Element("hierarchy")
    for label in labels:
        ET.SubElement(root,"node",{"package":package,"text":label,"clickable":"false","class":"android.widget.TextView"})
    if extra is not None: ET.SubElement(root,"node",extra)
    return ET.tostring(root,encoding="utf-8")
class Cases(unittest.TestCase):
    def check(self,data,valid=False):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"ui.xml";p.write_bytes(data)
            if valid: self.assertTrue(inspect(p).startswith("PASS "))
            else:
                with self.assertRaises((ValueError,ET.ParseError)): inspect(p)
    def test_01_valid(self): self.check(fixture(),True)
    def test_02_missing_title(self): self.check(fixture(LABELS[1:]))
    def test_03_missing_warning(self): self.check(fixture([x for x in LABELS if x!=LABELS[2]]))
    def test_04_wrong_package(self): self.check(fixture(package="other.app"))
    def test_05_clickable(self): self.check(fixture(extra={"package":PACKAGE,"clickable":"true"}))
    def test_06_editable(self): self.check(fixture(extra={"package":PACKAGE,"class":"android.widget.EditText"}))
    def test_07_malformed(self): self.check(b"<hierarchy>")
    def test_08_doctype(self): self.check(b"<!DOCTYPE hierarchy>"+fixture())
    def test_09_oversized(self): self.check(b" "*2000001)
    def test_10_wrong_root(self): self.check(b"<other/>")
if __name__=="__main__":
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Cases))
    if not result.wasSuccessful() or result.testsRun!=10: raise SystemExit(1)
    print("PASS 10 synthetic UI inspector cases only; no emulator or APK acceptance.")
