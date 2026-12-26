"""Draft differential receipt UI acceptance; never invoked automatically.

Review target: 13856e3470ee8e4de23034f5d0d7f7690c4f8d08
Receipt module blob: c90dc426ad49c4e4e815ebc844a562994dfd6f02
Requires a separately authorized, pinned, disposable offline Android runtime.
This module must be called by the existing runtime harness AFTER its 13 checks.
It performs no actions on import, does not build, install, persist, or access money.
"""
import os
import re

AUTHORIZATION = "MWD_RECEIPT_RUNTIME_DIFFERENTIAL_AUTHORIZED"

def run_differential(harness, authorization):
    """Perform four additional synthetic UI assertions after base acceptance."""
    require = harness.require
    require(authorization == AUTHORIZATION, "Separate differential authorization required")
    require(os.environ.get("GITHUB_ACTIONS") == "true" and
            os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
            "Disposable hosted runner required")
    require(re.fullmatch(r"emulator-\d+", harness.SERIAL), "Physical device forbidden")
    devices = harness.run("adb", "devices")[0].splitlines()[1:]
    require([line.split() for line in devices if line.strip()] ==
            [[harness.SERIAL, "device"]], "Exactly one online emulator required")
    require(harness.shell("getprop", "ro.kernel.qemu") == "1", "Not an emulator")
    require(harness.adb("emu", "avd", "name")[0].splitlines()[0] ==
            harness.AVD == "mwd_tracking_disposable", "Wrong AVD")
    require(harness.shell("getprop", "sys.boot_completed") == "1", "AVD not ready")
    require(harness.PACKAGE == "com.monedamundial.app.reconcilelab" and
            harness.shell("pm", "path", harness.PACKAGE).startswith("package:"),
            "Expected isolated DEMO package not present")
    require(len(harness.PASS) == 13, "Base runtime suite incomplete")
    # Reassert the existing fail-closed network gate; never weaken it.
    harness.verify_disconnected_avd()

    visible, tap, disabled = harness.visible, harness.tap, harness.disabled
    completed = []
    def accepted(name):
        completed.append(name)
        print(f"DIFFERENTIAL PASS {len(completed):02}: {name}", flush=True)

    # The base suite ends with a fresh launch and zero in-memory receipts.
    visible("DEMOSTRACIÓN: sin dinero real")
    visible("Comprobantes guardados: 0/20")
    disabled("Borrar comprobantes de sesión")
    tap("Siguiente estado simulado")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobantes guardados: 1/20")
    tap("Cancelación")
    tap("Siguiente estado simulado")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobantes guardados: 2/20")

    tap("Cancelación (1)")
    visible("Sin validez financiera")
    tap("Eliminar comprobante local")
    visible("Comprobante local eliminado.")
    visible("Comprobantes guardados: 1/20")
    visible("No hay comprobantes para este filtro")
    accepted("Remove one filtered synthetic receipt")

    # Removing the canceled order must not remove the independent confirmation.
    tap("Confirmación (1)")
    visible("Sin validez financiera")
    visible("Comprobantes guardados: 1/20")
    accepted("Preserve the other order and its status filter")

    tap("Todos")
    tap("Borrar comprobantes de sesión")
    visible("Comprobantes guardados: 0/20")
    visible("No hay comprobantes para este filtro")
    disabled("Borrar comprobantes de sesión")
    accepted("Clear only in-memory session receipts and disable empty clear")

    # The app must remain usable and preserve the financial disclaimer.
    tap("Entrega y reembolso")
    tap("Siguiente estado simulado")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobantes guardados: 1/20")
    tap("Borrar comprobantes de sesión")
    visible("Comprobantes guardados: 0/20")
    visible("DEMOSTRACIÓN: sin dinero real")
    accepted("Create a fresh synthetic receipt after clearing")

    require(len(completed) == 4, "Incomplete differential suite")
    # These are additional assertions, not a substitute for the base 13.
    return tuple(completed)

if __name__ == "__main__":
    raise SystemExit("Draft only: use the separately approved pinned runtime harness.")
