#!/usr/bin/env python3
"""Offline UI dump acceptance helper. No adb, network, installation or execution here."""
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

def inspect(path):
    raw=Path(path).read_bytes()
    if len(raw)>2_000_000 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError("unsafe UI dump")
    root=ET.fromstring(raw)
    if root.tag!="hierarchy":
        raise ValueError("unexpected hierarchy")
    package="com.monedamundial.app.reconcilelab"
    nodes=[n for n in root.iter("node") if n.get("package")==package]
    labels={n.get("text","") for n in nodes}
    expected={"MONEDA MUNDIAL","DEMO • Candidata independiente","CONEXIÓN DESACTIVADA",
        "Pendiente de validación técnica y autorización del entorno de pruebas. No se ejecutarán operaciones financieras."}
    if not expected.issubset(labels):
        raise ValueError("offline screen missing expected labels")
    if any(n.get("clickable")=="true" or n.get("class")=="android.widget.EditText" for n in nodes):
        raise ValueError("unexpected interactive app control")
    return "PASS offline candidate UI labels and absence of interactive app controls only"

if __name__=="__main__":
    if len(sys.argv)!=3 or sys.argv[1]!="MWD_OFFLINE_UI_INSPECTION_AUTHORIZED":
        raise SystemExit("authorization required")
    print(inspect(sys.argv[2]))
