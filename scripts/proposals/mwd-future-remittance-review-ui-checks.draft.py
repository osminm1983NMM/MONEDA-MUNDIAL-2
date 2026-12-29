"""DRAFT seven additional UI checks for the review-enhanced FUTURE candidate only.
Import only from a separately reviewed runtime harness after explicit owner approval.
Not part of the active 25-case frozen six-pillar run and not invoked on import.
The caller must already have verified host isolation, static APK inspection and launch.
"""
import time

def observe_disclosure(ui, locale):
    # Reuse a fresh hierarchy for every expected node visible in that frame.
    # Never reuse an XML frame after a swipe, tap or new review.
    expected = {
        "mwd_review_control_recipient": ("Destinatario ficticio: demo_hn_local · HN" if locale == "es"
                                         else "Fictional recipient: demo_hn_local · HN"),
        "mwd_review_control_delivery": ("Método de entrega: Retiro en efectivo" if locale == "es"
                                         else "Delivery method: Cash pickup"),
        "mwd_review_control_amounts": ("Envío: USD 100.00 · Comisión: USD 2.00" if locale == "es"
                                        else "Send: USD 100.00 · Fee: USD 2.00"),
        "mwd_review_control_rate": ("Tipo de cambio ficticio: 1 USD = 25 HNL" if locale == "es"
                                     else "Fictional exchange rate: 1 USD = 25 HNL"),
        "mwd_review_control_quote": "USD 102.00 | HNL 2500.00",
    }
    observed = set()
    while expected:
        ui.verify_host_network()
        first = next(iter(expected))
        root, _ = ui.seek("id:" + first)
        for identifier, phrase in tuple(expected.items()):
            node = ui.find(root, "id:" + identifier)
            if node is not None:
                ui.require(phrase.casefold() in [s.casefold() for s in ui.labels(node)],
                           "Disclosure text mismatch: " + identifier)
                observed.add(identifier)
                del expected[identifier]
        ui.require(first in observed, "Fresh disclosure node unavailable: " + first)
    ui.require(len(observed) == 5, "Incomplete fictional quote disclosure")
    ui.disabled_id("mwd_review_control_consume")

def run_review_ui_checks(ui):
    # Preconditions: Spanish, default USD 100.00 amount, no pending input,
    # new local session. Every action is on a synthetic, non-executable view.
    ui.id_text("mwd_review_control_heading","Revisión de cotización DEMO")
    ui.id_text("mwd_review_control_boundary","Solo revisión local, sin autorización de pago ni consentimiento real.")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    ui.result("Review control begins non-executable; no acknowledgment or consume available")

    ui.tap_id("mwd_review_control_open")
    observe_disclosure(ui, "es")
    ui.result("Review displays exact applied synthetic quote and consume stays disabled")

    # The disclosure observation must not consume the next one-use review window.
    # Start a fresh, independent 60-second fictional review without changing device time.
    ui.tap_id("mwd_review_control_open")
    ui.tap_id("mwd_review_control_ack")
    ui.tap_id("mwd_review_control_consume")
    ui.id_text("mwd_review_control_consumed","Revisión local concluida. No se realizó ningún pago.")
    ui.disabled_id("mwd_review_control_consume")
    ui.disabled_id("mwd_review_control_ack")
    ui.result("One-use local review completion does not submit payment or allow replay")

    ui.tap_id("mwd_review_control_open")
    ui.tap_id("mwd_review_control_ack")
    ui.edit_amount("12.34")
    ui.disabled_id("mwd_review_control_open")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    ui.tap_id("mwd_remit_restore_amount")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    ui.result("Unapplied amount prevents review and restoring amount does not restore previous acknowledgment")

    ui.tap_id("mwd_review_control_open")
    # The app has a 60-second local review limit; no device clock changes.
    time.sleep(65)
    ui.id_text("mwd_review_control_expired","Revisión vencida. Abre una nueva.")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    ui.result("Expired review cannot be acknowledged or consumed")

    ui.tap_id("mwd_remit_language")
    ui.id_text("mwd_review_control_heading","DEMO quote review")
    ui.id_text("mwd_review_control_boundary","Local review only, no payment authorization or real consent.")
    ui.tap_id("mwd_review_control_open")
    observe_disclosure(ui, "en")
    ui.tap_id("mwd_remit_language")
    ui.result("English review preserves the exact USD/HNL quote and no-authorization boundary")


    # An acknowledged quote must not survive a simulated status transition.
    # This is a FUTURE candidate case, not an addition to the frozen 25.
    ui.tap_id("mwd_review_control_open")
    ui.tap_id("mwd_review_control_ack")
    ui.tap_id("mwd_remit_advance")
    ui.id_text("mwd_remit_status","USD → HNL | Orden confirmada (DEMO)")
    ui.id_text("mwd_review_control_order_closed","Esta orden ya avanzó. Inicia un ejemplo nuevo para revisar otra cotización.")
    ui.disabled_id("mwd_review_control_open")
    ui.disabled_id("mwd_review_control_ack")
    ui.disabled_id("mwd_review_control_consume")
    ui.tap_id("mwd_remit_scenario_delivery")
    ui.id_text("mwd_remit_status","USD → HNL | Cotización preparada")
    ui.tap_id("mwd_review_control_open")
    ui.id_text("mwd_review_control_quote","USD 102.00 | HNL 2500.00")
    ui.disabled_id("mwd_review_control_consume")
    ui.result("Order transition invalidates prior review; a fresh order requires new acknowledgment")
