#!/usr/bin/env python3
"""Draft offline evidence reviewer for integrated Android DEMO.
No ADB, device access, installation, networking or financial operations.
Structural XML checks are not proof of actual runtime, screenshots or provenance.
"""
import argparse
import hashlib
import os
import re
import stat
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.monedamundial.app.offlinedemo"
REVISION = "c73178c46383064a19448a3cea8822274f9726dd"
REQUIRED = frozenset((
    "Moneda Mundial 2.0",
    "DEMO — SIN DINERO REAL",
    "Remesas USD–HNL",
    "DEMO — cotización ficticia; no es oferta ni comprobante de pago.",
    "Neto histórico ficticio: USD 0.00",
    "Desembolso histórico ficticio bruto: HNL 2500.00",
    "Desembolso histórico HNL bruto; recuperación no verificada.",
    "Moneda Mundial Digital",
    "Cobertura aritmética ficticia: Suficiente",
    "Redención pendiente simulada (centavos USD): 1000",
    "Coin Wins — nombre provisional",
    "Unidades reservadas ficticias: 100",
    "DEMO — reservas, precio de mercado y emisión no verificados. Sin conversión ni fondos reales.",
    "Sin conexión financiera, sin persistencia y sin comprobantes de pago reales.",
))
LIMIT = 2 * 1024 * 1024

def require(condition, message):
    if not condition:
        raise ValueError(message)

def inspect_bytes(data):
    require(isinstance(data, bytes) and 0 < len(data) <= LIMIT, "invalid XML size")
    decoded = data.decode("utf-8", errors="strict")
    require(not re.search(r"<!\s*(DOCTYPE|ENTITY)", decoded, re.I), "XML declaration forbidden")
    root = ET.fromstring(decoded)
    require(root.tag == "hierarchy", "invalid hierarchy")
    nodes = list(root.iter("node"))
    require(0 < len(nodes) <= 5000, "invalid node count")
    labels = set()
    for node in nodes:
        if node.get("package") != PACKAGE:
            continue
        klass = node.get("class", "")
        require(node.get("password") == "false" and not klass.endswith(
            ("EditText", "Button", "CheckBox", "Switch", "RadioButton")), "unexpected sensitive or interactive control")
        require(node.get("clickable") == "false" and node.get("long-clickable") == "false",
                "unexpected interactive node")
        for attr in ("text", "content-desc"):
            label = " ".join(node.get(attr, "").split())
            if not label:
                continue
            require(label in REQUIRED, "unexpected candidate label or amount")
            bounds = re.fullmatch(r"\[(\d{1,5}),(\d{1,5})\]\[(\d{1,5}),(\d{1,5})\]", node.get("bounds", ""))
            require(bounds is not None, "missing label bounds")
            x1, y1, x2, y2 = map(int, bounds.groups())
            require(x2 > x1 and y2 > y1, "empty label bounds")
            require(node.get("visible-to-user", "true") == "true", "invisible label")
            labels.add(label)
    require(labels, "no candidate labels")
    return labels

def read_capture(path, expected):
    require(re.fullmatch(r"[a-f0-9]{64}", expected), "invalid reviewed capture digest")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= LIMIT, "invalid capture file")
        data = stream.read(LIMIT + 1)
    require(len(data) == info.st_size, "capture length changed")
    require(hashlib.sha256(data).hexdigest() == expected, "capture digest mismatch")
    return (info.st_dev, info.st_ino), inspect_bytes(data)

def review_phase(specs, used):
    require(1 <= len(specs) <= 12, "provide 1 to 12 captures per phase")
    all_labels = set()
    for index, (path, digest) in enumerate(specs):
        identity, labels = read_capture(Path(path), digest)
        require(identity not in used, "capture file reused")
        used.add(identity)
        if index == 0:
            require({"Moneda Mundial 2.0", "DEMO — SIN DINERO REAL"} <= labels, "missing initial DEMO identity")
        all_labels.update(labels)
    require(all_labels == REQUIRED, "incomplete 14-label coverage")
    return len(all_labels)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization", choices=["MWD_INTEGRATED_UI_REVIEW_AUTHORIZED"])
    parser.add_argument("--initial", action="append", nargs=2, metavar=("XML", "SHA256"), required=True)
    parser.add_argument("--restart", action="append", nargs=2, metavar=("XML", "SHA256"), required=True)
    parser.add_argument("--reviewed-revision", choices=[REVISION], required=True)
    parser.add_argument("--reviewed-apk-sha256", required=True)
    parser.add_argument("--reviewed-signer-sha256", required=True)
    args = parser.parse_args()
    try:
        for digest in (args.reviewed_apk_sha256, args.reviewed_signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", digest), "invalid declared binary or signer digest")
        used = set()
        initial = review_phase(args.initial, used)
        restart = review_phase(args.restart, used)
        print("PASS: structural XML label coverage only:", initial, restart)
        print("Declared revision:", args.reviewed_revision)
        print("Declared APK SHA-256:", args.reviewed_apk_sha256)
        print("Declared signer SHA-256:", args.reviewed_signer_sha256)
        print("PENDING: independent provenance, actual restart, screenshots, crash/ANR review, isolation and runtime acceptance.")
    except (ValueError, OSError, ET.ParseError):
        parser.exit(1, "REJECT UI EVIDENCE: invalid, unexpected or incomplete capture; inspect privately.\n")

if __name__ == "__main__":
    main()
