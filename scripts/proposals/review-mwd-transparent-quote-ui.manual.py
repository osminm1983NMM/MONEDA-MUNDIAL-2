#!/usr/bin/env python3
"""Draft offline XML evidence review for transparent quote UI; no device/network access.
Only verifies labelled evidence, not provenance, touch behavior or screenshots.
"""
import argparse
import hashlib
import os
import re
import stat
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.monedamundial.app.offlinedemo"
REVISION = "128c93c4c61e84a4948fa94a81b17e1e4ae36e13"
LIMIT = 2 * 1024 * 1024
RATE = "Tasa ficticia: 1 USD = 25 HNL"
NOTICE = "DEMO — comisión y tasa ficticias; no es oferta ni comprobante de pago."
INVALID = "DEMO — ingresa un importe ficticio válido entre USD 1.00 y USD 1000.00."
BASE = frozenset((
    "Moneda Mundial 2.0", "DEMO — SIN DINERO REAL", "Remesas USD–HNL",
    "DEMO — cotización ficticia; no es oferta ni comprobante de pago.",
    "Neto histórico ficticio: USD 0.00",
    "Desembolso histórico ficticio bruto: HNL 2500.00",
    "Desembolso histórico HNL bruto; recuperación no verificada.",
    "Simulador de remesas USD–HNL", "Escenario ficticio independiente del historial",
    "Importe ficticio en USD (1.00 a 1000.00)", "Usa punto decimal, por ejemplo 100.00.",
    "Sin envío, cobro, pago ni conversión real.", "Moneda Mundial Digital",
    "Cobertura aritmética ficticia: Suficiente",
    "Redención pendiente simulada (centavos USD): 1000",
    "Coin Wins — nombre provisional", "Unidades reservadas ficticias: 100",
    "DEMO — reservas, precio de mercado y emisión no verificados. Sin conversión ni fondos reales.",
    "Sin conexión financiera, sin persistencia y sin comprobantes de pago reales.",
))
STATES = {
    "initial": ("100.00", "USD 100.00", "USD 102.00", "HNL 2500.00"),
    "fraction": ("1.01", "USD 1.01", "USD 3.01", "HNL 25.25"),
    "invalid": ("1.001", None, None, None),
    "recovery": ("2", "USD 2.00", "USD 4.00", "HNL 50.00"),
    "maximum": ("1000.00", "USD 1000.00", "USD 1002.00", "HNL 25000.00"),
    "restart": ("100.00", "USD 100.00", "USD 102.00", "HNL 2500.00"),
}
FIELD = "Importe ficticio en dólares"

def require(condition, message):
    if not condition:
        raise ValueError(message)

def read_capture(path, digest):
    require(re.fullmatch(r"[a-f0-9]{64}", digest), "invalid digest")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as f:
        st = os.fstat(f.fileno())
        require(stat.S_ISREG(st.st_mode) and 0 < st.st_size <= LIMIT, "invalid XML file")
        data = f.read(LIMIT + 1)
    require(len(data) == st.st_size and hashlib.sha256(data).hexdigest() == digest,
            "capture integrity mismatch")
    decoded = data.decode("utf-8")
    require(not re.search(r"<!\s*(DOCTYPE|ENTITY)", decoded, re.I), "XML declarations forbidden")
    root = ET.fromstring(decoded)
    require(root.tag == "hierarchy", "unexpected root")
    nodes = list(root.iter("node"))
    require(0 < len(nodes) <= 5000, "invalid node count")
    return (st.st_dev, st.st_ino), nodes

def review_phase(phase, captures, used):
    amount, principal, total, destination = STATES[phase]
    expected = BASE | ({INVALID} if principal is None else {
        NOTICE, RATE, "Principal: "+principal, "Comisión ficticia: USD 2.00",
        "Total ficticio: "+total, "Destino ficticio: "+destination,
    })
    seen, edit_seen = set(), False
    require(1 <= len(captures) <= 12, "invalid capture count")
    for path, digest in captures:
        identity, nodes = read_capture(Path(path), digest)
        require(identity not in used, "capture file reused")
        used.add(identity)
        edits = 0
        for node in nodes:
            if node.get("package") != PACKAGE:
                continue
            klass = node.get("class", "")
            require(node.get("password") == "false", "unexpected password control")
            if klass.endswith("EditText"):
                edits += 1
                require(node.get("content-desc") == FIELD and node.get("text") == amount,
                        "wrong or unexpected editable amount")
                edit_seen = True
                continue
            require(not klass.endswith(("Button", "CheckBox", "Switch", "RadioButton")),
                    "unexpected action control")
            require(node.get("clickable") == "false" and node.get("long-clickable") == "false",
                    "unexpected actionable view")
            for attr in ("text", "content-desc"):
                label = " ".join(node.get(attr, "").split())
                if not label:
                    continue
                require(label in expected, "unexpected or stale financial label")
                b = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds",""))
                require(b is not None, "missing bounds")
                x1,y1,x2,y2 = map(int,b.groups())
                require(x2>x1 and y2>y1 and node.get("visible-to-user","true")=="true", "invisible label")
                seen.add(label)
        require(edits <= 1, "multiple edit controls")
    require(edit_seen and seen == expected, "incomplete phase evidence")
    return len(seen)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_TRANSPARENT_QUOTE_UI_REVIEW_AUTHORIZED"])
    p.add_argument("--revision", choices=[REVISION], required=True)
    p.add_argument("--apk-sha256", required=True)
    p.add_argument("--signer-sha256", required=True)
    for phase in STATES:
        p.add_argument("--"+phase, action="append", nargs=2, required=True, metavar=("XML","SHA256"))
    a = p.parse_args()
    try:
        for digest in (a.apk_sha256,a.signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", digest), "invalid declared binary digest")
        used = set()
        for phase in STATES:
            print(phase, "label coverage:", review_phase(phase,getattr(a,phase),used))
        print("PASS: structural evidence review only; no runtime acceptance implied.")
        print("PENDING: actual interactions, capture provenance, visual clipping, crash/ANR and isolation review.")
    except (OSError, ValueError, ET.ParseError) as exc:
        p.exit(1,"REJECT: "+str(exc)+"\n")
if __name__ == "__main__":
    main()
