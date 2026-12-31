"""DRAFT: two additional native checks for the draft-generation remittance candidate.
Not part of the frozen 25 or staged 51; never executes on import.
A separately approved, source-pinned runtime harness must start from Spanish,
a fresh USD 100.00 quote and verified host isolation.
Pure reducer replay assertions are covered by the separate authorized 32-case log.
"""
import re

def reference(ui):
    _, node = ui.seek("id:mwd_remit_reference")
    matches = [re.fullmatch(r"Referencia ficticia: (demo-[a-z0-9]{16,64})", label)
               for label in ui.labels(node)]
    ids = {m.group(1) for m in matches if m}
    ui.require(len(ids) == 1, "Exact synthetic order reference unavailable")
    return next(iter(ids))

def run_draft_generation_ui_checks(ui):
    ui.verify_host_network()
    ui.id_text("mwd_remit_principal", "Envío: USD 100.00")
    ui.id_text("mwd_remit_status", "USD → HNL | Cotización preparada")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    initial = reference(ui)
    ui.tap_id("mwd_review_control_open")
    ui.tap_id("mwd_review_control_ack")
    # Same numerical amount, different exact text; the review must remount.
    ui.edit_amount("100.0")
    _, field = ui.seek("id:mwd_remit_amount")
    ui.require("100.0" in ui.labels(field), "Equivalent draft representation not entered")
    ui.id_text("mwd_remit_principal", "Envío: USD 100.00")
    ui.id_text("mwd_remit_total", "Total: USD 102.00")
    ui.require(reference(ui) == initial, "Equivalent draft must preserve order identity")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    ui.tap_id("mwd_review_control_open")
    ui.id_text("mwd_review_control_quote", "USD 102.00 | HNL 2500.00")
    ui.disabled_id("mwd_review_control_consume")
    ui.result("Equivalent amount edit invalidates local acknowledgment without changing quote or order")

    ui.verify_host_network()
    ui.tap_id("mwd_remit_advance")
    ui.id_text("mwd_remit_status", "USD → HNL | Orden confirmada (DEMO)")
    ui.tap_id("mwd_remit_receipt_save")
    ui.id_text("mwd_remit_receipt_count", "Comprobantes guardados: 1/20")
    ui.edit_amount("25.00")
    ui.disabled_id("mwd_remit_receipt_save")
    ui.id_text("mwd_remit_receipt_count", "Comprobantes guardados: 1/20")
    ui.tap_id("mwd_remit_restore_amount")
    ui.require(reference(ui) == initial, "Restore must preserve the original order")
    ui.id_text("mwd_remit_status", "USD → HNL | Orden confirmada (DEMO)")
    ui.tap_id("mwd_remit_receipt_save")
    ui.id_text("mwd_remit_receipt_message", "Este comprobante ya está guardado.")
    ui.id_text("mwd_remit_receipt_count", "Comprobantes guardados: 1/20")
    ui.verify_host_network()
    ui.result("Draft edit and restore preserve one local receipt and prevent duplicate save")
