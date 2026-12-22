#!/usr/bin/env python3
"""Manual acceptance of captured OFFLINE LAB UI hierarchies only.

No ADB commands, network, credentials, database, or device access.
Requires trusted evidence from a disposable emulator, captured after initial
launch and after a genuine force-stop/relaunch of the same inspected APK.
This parser cannot establish capture provenance or prove a restart occurred.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import stat
import xml.etree.ElementTree as ET

PACKAGE = "com.monedamundial.app.reconcilelab"
REQUIRED = {
    "MONEDA MUNDIAL",
    "DEMO • Candidata independiente",
    "CONEXIÓN DESACTIVADA",
    "Pendiente de validación técnica y autorización del entorno de pruebas. No se ejecutarán operaciones financieras.",
}
FORBIDDEN = (
    "Accede a Moneda Mundial", "Iniciar sesión", "Crear cuenta de prueba",
    "Correo electrónico", "Contraseña", "TU CUENTA PERSONAL DE PRUEBA",
    "Saldo disponible ficticio", "Transferir MWD", "Confirmar transferencia",
    "Registrar aportación", "Mis movimientos", "Mis retiros",
    "Remesas y retiros", "Coin / Digital", "Coin ↔ Digital",
    "Actualizar saldo e historial", "Administración", "Cerrar sesión",
    "Código de prueba:", "MWD-", "Recibirías:", "Confirmar conversión",
)
LIMIT = 2 * 1024 * 1024


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def inspect(path, approved_hash):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as handle:
        info = os.fstat(handle.fileno())
        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= LIMIT,
                "invalid UI capture file")
        data = handle.read(LIMIT + 1)
    require(len(data) == info.st_size and len(data) <= LIMIT, "invalid capture length")
    require(hashlib.sha256(data).hexdigest() == approved_hash,
            "capture differs from independently reviewed digest")
    require(not re.search(rb"<!\s*(DOCTYPE|ENTITY)", data, re.I),
            "XML declarations not allowed")
    root = ET.fromstring(data.decode("utf-8"))
    require(root.tag == "hierarchy", "expected Android UI hierarchy")
    nodes = [node for node in root.iter("node") if node.get("package") == PACKAGE]
    require(nodes, "candidate package not represented in capture")
    texts = set()
    for node in nodes:
        require(node.get("password") != "true" and
                not node.get("class", "").endswith("EditText"), "input field exposed")
        require(node.get("clickable") == "false" and
                node.get("long-clickable") == "false",
                "unexpected interactive candidate element")
        for attr in ("text", "content-desc"):
            value = " ".join(node.get(attr, "").split())
            if value:
                texts.add(value)
                require(not any(word.casefold() in value.casefold() for word in FORBIDDEN),
                        "connected or financial content exposed")
                require(not re.search(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", value),
                        "email exposed")
    # UIAutomator can merge descendant text into accessibility descriptions.
    # Exact individual labels are required here; unexpected merging fails closed.
    require(REQUIRED <= texts, "required offline notice not fully represented")
    require(texts <= REQUIRED, "unexpected text exposed in candidate UI")
    return len(nodes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization", choices=["MWD_OFFLINE_UI_REVIEW_ONLY"])
    parser.add_argument("--initial", type=Path, required=True)
    parser.add_argument("--initial-sha256", required=True)
    parser.add_argument("--restart", type=Path, required=True)
    parser.add_argument("--restart-sha256", required=True)
    parser.add_argument("--approved-apk-sha256", required=True)
    parser.add_argument("--reviewed-revision", required=True)
    args = parser.parse_args()
    try:
        for value in (args.initial_sha256, args.restart_sha256, args.approved_apk_sha256):
            require(re.fullmatch(r"[0-9a-f]{64}", value), "invalid reviewed SHA-256")
        require(re.fullmatch(r"[0-9a-f]{40}", args.reviewed_revision),
                "invalid revision")
        require(args.initial.resolve(strict=True) != args.restart.resolve(strict=True),
                "provide separate initial and restart captures")
        for path, expected in ((args.initial, args.initial_sha256),
                               (args.restart, args.restart_sha256)):
            inspect(path, expected)
        print("PASS: captured offline UI content only; provenance/restart require external review.")
        print("Declared APK SHA-256:", args.approved_apk_sha256)
        print("Declared revision:", args.reviewed_revision)
        print("PENDING: connected identity, balances, transfers, conversion, history and SQL acceptance.")
    except (OSError, ValueError, ET.ParseError) as exc:
        parser.exit(1, "REJECT OFFLINE UI: " + str(exc) + "\n")


if __name__ == "__main__":
    main()
