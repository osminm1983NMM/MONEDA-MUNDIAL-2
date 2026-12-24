#!/usr/bin/env python3
"""Draft: review UIAutomator XML for the refund-disclosure DEMO candidate.
No ADB, network, device access or installation. Content review is not capture
provenance or evidence that a real restart occurred. Separate external review required.
"""
import argparse
import hashlib
import os
import re
import stat
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.monedamundial.app.offlinedemo"
REVISION = "8a367f713bf7989d0cb5b41e826b772c88642d48"
REQUIRED = frozenset((
    "Moneda Mundial 2.0",
    "DEMO — SIN DINERO REAL",
    "Remesas USD–HNL",
    "Conciliación histórica simulada: Coincide",
    "Neto USD histórico ficticio (cobros menos reembolsos): USD 0.00",
    "Desembolso HNL histórico ficticio (bruto, recuperación no verificada): HNL 2500.00",
    "Reembolso USD simulado. La recuperación del desembolso HNL no está verificada; no implica liquidación final.",
    "Seguimiento de remesa ficticia",
    "DEMO — NO ES COMPROBANTE DE PAGO",
    "Estado: Reembolso simulado",
    "Revisión: Historial ficticio coincide",
    "Principal USD (centavos): 10000",
    "Comisión USD (centavos): 200",
    "Total USD (centavos): 10200",
    "Destino HNL (centavos): 250000",
    "Incidencias de orden: 0",
    "Moneda Mundial Digital",
    "Cobertura aritmética ficticia: Sí",
    "Redención pendiente simulada (centavos USD): 1000",
    "Coin Wins — nombre provisional",
    "Unidades emitidas ficticias: 0",
    "Unidades reservadas ficticias: 100",
    "Sin conexión financiera. Sin operaciones reales. Reservas y proveedor no verificados.",
))
LIMIT = 2 * 1024 * 1024

def require(ok, message):
    if not ok:
        raise ValueError(message)

def inspect_bytes(data, *, require_bounds=False):
    require(isinstance(data, bytes) and 0 < len(data) <= LIMIT, "invalid capture size")
    require(not re.search(rb"<!\s*(DOCTYPE|ENTITY)", data, re.I), "XML declaration forbidden")
    root = ET.fromstring(data.decode("utf-8"))
    require(root.tag == "hierarchy", "invalid hierarchy")
    nodes = list(root.iter("node"))
    require(0 < len(nodes) <= 5000, "invalid node count")
    texts = set()
    seen = False
    for node in nodes:
        if node.get("package") != PACKAGE:
            continue
        seen = True
        klass = node.get("class", "")
        require(node.get("password") == "false" and not klass.endswith(("EditText", "Button", "CheckBox", "Switch", "RadioButton")), "interactive or sensitive control")
        require(node.get("clickable") == "false" and node.get("long-clickable") == "false", "unexpected clickable control")
        for attr in ("text", "content-desc"):
            value = " ".join(node.get(attr, "").split())
            if value:
                require(value in REQUIRED, "unexpected candidate label or amount")
                if require_bounds:
                    bounds = re.fullmatch(r"\[(\d{1,5}),(\d{1,5})\]\[(\d{1,5}),(\d{1,5})\]", node.get("bounds", ""))
                    require(bounds is not None, "missing or invalid label bounds")
                    x1, y1, x2, y2 = map(int, bounds.groups())
                    require(x2 > x1 and y2 > y1, "empty label bounds")
                    require(node.get("visible-to-user", "true") == "true", "label marked invisible")
                    # XML bounds are only structural evidence; screenshots and display review remain mandatory.
                texts.add(value)
    require(seen and texts, "no candidate content")
    return texts

def read_capture(path, expected, *, require_bounds=False):
    require(re.fullmatch(r"[a-f0-9]{64}", expected), "invalid reviewed capture digest")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as handle:
        info = os.fstat(handle.fileno())
        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= LIMIT, "invalid regular capture")
        data = handle.read(LIMIT + 1)
    require(len(data) == info.st_size, "capture length changed")
    require(hashlib.sha256(data).hexdigest() == expected, "capture digest mismatch")
    return (info.st_dev, info.st_ino), inspect_bytes(data, require_bounds=require_bounds)

def review_phase(specs, used, *, require_bounds=False):
    require(1 <= len(specs) <= 12, "provide 1 to 12 captures per phase")
    labels = set()
    for path, digest in specs:
        identity, seen = read_capture(Path(path), digest, require_bounds=require_bounds)
        require(identity not in used, "capture file reused")
        used.add(identity)
        labels.update(seen)
    require(labels == REQUIRED, "missing fixture labels in phase")
    return len(labels)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_REFUND_UI_REVIEW_AUTHORIZED"])
    p.add_argument("--initial", action="append", nargs=2, metavar=("XML", "SHA256"), required=True)
    p.add_argument("--restart", action="append", nargs=2, metavar=("XML", "SHA256"), required=True)
    p.add_argument("--reviewed-revision", choices=[REVISION], required=True)
    p.add_argument("--reviewed-apk-sha256", required=True)
    p.add_argument("--reviewed-signer-sha256", required=True)
    a = p.parse_args()
    try:
        for v in (a.reviewed_apk_sha256, a.reviewed_signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", v), "invalid reviewed binary or signer digest")
        used = set()
        initial = review_phase(a.initial, used, require_bounds=True)
        restart = review_phase(a.restart, used, require_bounds=True)
        print("PASS: captured synthetic financial UI labels with nonempty bounds:", initial, restart)
        print("Bounds do not establish actual display visibility or capture authenticity.")
        print("Declared revision:", a.reviewed_revision)
        print("Declared APK SHA-256:", a.reviewed_apk_sha256)
        print("Declared signer SHA-256:", a.reviewed_signer_sha256)
        print("PENDING: independent capture provenance, foreground activity, actual restart, emulator isolation and runtime acceptance.")
    except (ValueError, OSError, ET.ParseError) as exc:
        p.exit(1, "REJECT UI EVIDENCE: "+str(exc)+"\n")

if __name__ == "__main__":
    main()
