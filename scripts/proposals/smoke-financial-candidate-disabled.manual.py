#!/usr/bin/env python3
"""Manual offline acceptance of the disabled candidate on a fresh emulator only."""
import argparse
import hashlib
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.monedamundial.financialcandidate"
APK = "MonedaMundial-Financial-Candidate-DISABLED.apk"
REQUIRED = ("CANDIDATA FINANCIERA", "SIN DINERO REAL", "Servicio financiero no conectado.")
FORBIDDEN = ("Correo de laboratorio", "Contraseña de laboratorio", "Iniciar sesión", "Actualizar billetera", "Consultar estado", "Enviar dinero", "Recargar")

def adb(serial, *args, timeout=45):
    return subprocess.check_output(["adb", "-s", serial, *args], timeout=timeout, text=True).strip()

def require_offline(serial):
    for key, expected in (("airplane_mode_on", "1"), ("wifi_on", "0")):
        if adb(serial, "shell", "settings", "get", "global", key) != expected:
            raise RuntimeError("Emulator must be offline: " + key)
    if adb(serial, "shell", "settings", "get", "global", "mobile_data") != "0":
        raise RuntimeError("Mobile data must be disabled")

def check_screen(serial):
    until = time.monotonic() + 90
    while time.monotonic() < until:
        require_offline(serial)
        try:
            adb(serial, "shell", "uiautomator", "dump", "/sdcard/mwd-financial-disabled.xml")
            xml = adb(serial, "shell", "cat", "/sdcard/mwd-financial-disabled.xml")
            nodes = [n for n in ET.fromstring(xml).iter("node") if n.get("package") == PACKAGE]
        except (subprocess.SubprocessError, ET.ParseError):
            time.sleep(2)
            continue
        text = " ".join(n.get("text", "") + " " + n.get("content-desc", "") for n in nodes)
        if any(s in text for s in FORBIDDEN) or any(n.get("class") == "android.widget.EditText" for n in nodes):
            raise RuntimeError("Disabled candidate exposed authentication or finance controls")
        if all(s in text for s in REQUIRED):
            return
        time.sleep(2)
    raise RuntimeError("Disabled screen not reached")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--serial", required=True)
    parser.add_argument("--artifact", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--authorize-offline-emulator", action="store_true")
    args = parser.parse_args()
    if not args.authorize_offline_emulator or not re.fullmatch(r"emulator-\d+", args.serial) or not re.fullmatch(r"[a-f0-9]{40}", args.revision):
        raise SystemExit("Explicit authorization, disposable emulator and exact revision required")
    serial = args.serial
    apk = args.artifact / APK
    if (args.artifact / "revision.txt").read_text().strip() != args.revision:
        raise RuntimeError("Revision mismatch")
    digest = (args.artifact / "SHA256SUMS").read_text().split()
    if len(digest) != 2 or digest[1] != APK or not re.fullmatch(r"[a-f0-9]{64}", digest[0]):
        raise RuntimeError("Invalid checksum")
    with apk.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest[0]:
            raise RuntimeError("APK digest mismatch")
    if adb(serial, "shell", "getprop", "ro.kernel.qemu") != "1" or adb(serial, "shell", "getprop", "sys.boot_completed") != "1":
        raise RuntimeError("Refusing non-emulator or unbooted target")
    require_offline(serial)
    if "package:" + PACKAGE in adb(serial, "shell", "pm", "list", "packages", PACKAGE).splitlines():
        raise RuntimeError("Use a fresh emulator")
    adb(serial, "shell", "input", "keyevent", "82")
    adb(serial, "install", str(apk), timeout=180)
    try:
        for _ in range(2):
            adb(serial, "shell", "am", "force-stop", PACKAGE)
            adb(serial, "shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
            check_screen(serial)
        print("PASS: disabled candidate starts and restarts offline without login or finance controls")
    finally:
        adb(serial, "shell", "am", "force-stop", PACKAGE)

if __name__ == "__main__":
    main()
