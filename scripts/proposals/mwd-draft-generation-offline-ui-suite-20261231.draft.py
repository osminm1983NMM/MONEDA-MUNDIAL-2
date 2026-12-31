"""Inactive draft-generation candidate UI cases (25+7+10+9+2).

No import-time UI, ADB, emulator, install or build action. No standalone launcher.
Requires a separately authorized future build/runtime launcher, successful mount
diagnostic, an inspected future APK and a verified disposable Android guest.
The authorization token is a guard, NOT proof of owner approval by itself.
"""
import hashlib
import os
import re
from pathlib import Path
from types import ModuleType

AUTH = "MWD_DRAFT_GENERATION_53_RUNTIME_AUTHORIZED"
ADAPTER_FILENAME = "mwd-six-pillar-host-runtime-launch-evidence.draft.py"
ADAPTER_BLOB = "c509964f22ceafd02d8f59125586eb8c7d86ec01"
PROPOSALS = Path(__file__).resolve().parent
ORIGINAL_LABELS = (
        "Offline launch and synthetic-only banner",
        "Default exact USD/HNL quote",
        "Stable amount and control IDs with enforced disabled behavior",
        "Quoted scenario has zero modeled financial records and clear evidence boundary",
        "Invalid amount blocks calculation and progression",
        "Custom decimal quote and unapplied amount guard",
        "Simulated confirmation is not funding",
        "Receipt creation and duplicate prevention",
        "Simulated delivery and receipt update",
        "Paid scenario keeps USD funding and HNL payout separate",
        "Terminal simulated refund and receipt filter",
        "Refund zeroes USD net without claiming HNL recovery",
        "Cancellation before confirmation on a separate synthetic order",
        "Cancellation after confirmation without modeled funding",
        "Expiry on a separate synthetic order",
        "Unique synthetic receipt deletion leaves other receipts intact",
        "Independent digital-asset boundaries",
        "Pay displays fictional draft with no verified recipient or payment",
        "Nexus shows conserved synthetic request allocation and no real consent or funds",
        "Intelligence shows illustrative goal and monthly calculation without automatic action",
        "Pay English preview preserves amount and no-payment guard",
        "Nexus English preview preserves separate USD amounts and consent boundary",
        "Intelligence English preview preserves fictional assumptions and action guard",
        "Language switch preserves fictional quote and stable IDs",
        "Force-stop and relaunch reset session-only data",
    )
GROUPS = (
    ("mwd-future-remittance-review-ui-checks.draft.py", "39ee1f9fcf567b368a22cf992f48bc307aeb8621", "run_review_ui_checks", (
        "Review control begins non-executable; no acknowledgment or consume available",
        "Review displays exact applied synthetic quote and consume stays disabled",
        "One-use local review completion does not submit payment or allow replay",
        "Unapplied amount prevents review and restoring amount does not restore previous acknowledgment",
        "Expired review cannot be acknowledged or consumed",
        "English review preserves the exact USD/HNL quote and no-authorization boundary",
        "Order transition invalidates prior review; a fresh order requires new acknowledgment",
    )),
    ("mwd-interactive-pillar-ui-cases.draft.py", "e803dc00332bdd93728b1aa245beb1edc88540f1", "run_interactive_pillar_ui_cases", (
        "Pay reserved fictional phone projects draft without verification or submission",
        "Pay invalid fixture creates no draft",
        "Pay recovers independent reserved email example",
        "Nexus full fictional coverage conserves request without reserving funds",
        "Nexus empty proposed contributions preserves entire uncovered amount",
        "Nexus returns to independent partially covered fixture",
        "Intelligence separates savings gap from zero budget shortfall",
        "Intelligence displays distinct fictional budget shortfall and goal gap",
        "Intelligence returns to sufficient illustrative budget",
        "Independent selections survive locale switch without changing remittance or digital-asset boundaries",
    )),
    ("mwd-asset-scenario-ui-cases.draft.py", "a92c0aa7a05b6286b7cc9959341d8b11a435f570", "run_asset_scenario_ui_checks", (
        "Stable fictional request changes pending subset without changing liabilities or authorization",
        "Modeled redemption settlement is blocked by insufficient reserve",
        "Modeled pending cancellation does not erase underlying liabilities",
        "Covered modeled settlement reduces reserve and liability equally without real authorization",
        "Variable allocation uses fictional reserve without increasing issued supply",
        "Variable allocation reaches the hypothetical ceiling without issuance",
        "Over-ceiling allocation fails closed and preserves modeled quantities",
        "Release restores only fictional unused capacity without issuance or transfer",
        "Independent asset scenarios preserve remittance quote and warnings across language switch",
    )),
    ("mwd-remittance-draft-generation-ui-cases-20261231.draft.py", "5218f2c1da3c44f045af262b15b24c123322c74b", "run_draft_generation_ui_checks", (
        "Equivalent amount edit invalidates local acknowledgment without changing quote or order",
        "Draft edit and restore preserve one local receipt and prevent duplicate save",
    )),
)
TOTAL = 53


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def read_pinned(filename, blob):
    path = PROPOSALS / filename
    require(path.is_file() and not path.is_symlink() and path.resolve() == path,
            "Expected regular proposal file: " + filename)
    payload = path.read_bytes()
    header = ("blob %d" % len(payload)).encode("ascii") + b"\x00"
    require(hashlib.sha1(header + payload).hexdigest() == blob,
            "Proposal content changed: " + filename)
    return path, payload


def reset_local_session(ui):
    # Reconfirm the host and guest guards before every new group.
    ui.verify_disconnected_avd()
    ui.shell("am", "force-stop", ui.PACKAGE)
    ui.launch()
    ui.id_text("mwd_title", "MONEDA MUNDIAL 2.0")
    ui.id_text("mwd_offline_banner", "DEMO • OFFLINE")
    ui.id_text("mwd_remit_banner", "DEMOSTRACIÓN: sin dinero real")
    ui.id_text("mwd_remit_principal", "Envío: USD 100.00")
    ui.id_text("mwd_remit_receipt_count", "Comprobantes guardados: 0/20")
    # Refuse the frozen candidate: the future review interface must be present.
    ui.id_text("mwd_review_control_heading", "Revisión de cotización DEMO")


def run_draft_generation_offline_ui_suite(ui, authorization):
    require(authorization == AUTH, "Separate future UI authorization required")
    require(os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
            "Disposable GitHub-hosted runner only")
    require(re.fullmatch(r"emulator-\d+", os.environ.get("ANDROID_SERIAL", ""))
            is not None and ui.SERIAL == os.environ["ANDROID_SERIAL"],
            "A physical device is forbidden")
    path, _ = read_pinned(ADAPTER_FILENAME, ADAPTER_BLOB)
    require(Path(ui.__file__).resolve() == path, "Wrong runtime adapter")
    require(callable(ui.verify_private_tmpfs_mounts), "Mount identity proof required")
    require(isinstance(ui.PASS, list) and not ui.PASS, "Nonempty or invalid result ledger")
    expected = ORIGINAL_LABELS + tuple(label for _, _, _, labels in GROUPS for label in labels)
    require(len(expected) == TOTAL and len(set(expected)) == TOTAL, "Invalid case manifest")
    # Read and authenticate every case before any UI action. Load only on
    # explicit invocation, after confirming the isolated environment.
    prepared = [(entry, read_pinned(entry[0], entry[1])) for entry in GROUPS]
    ui.verify_disconnected_avd()
    modules = []
    for index, (entry, (case_path, payload)) in enumerate(prepared):
        module = ModuleType("mwd_future_ui_group_" + str(index))
        module.__file__ = str(case_path)
        exec(compile(payload, str(case_path), "exec"), module.__dict__)
        func = getattr(module, entry[2], None)
        require(callable(func), "Missing group entry: " + entry[2])
        modules.append((func, entry[3]))
    completed = ()
    # Fail closed on the first missing, extra, out-of-order or failed case.
    for func, labels in [(ui.suite, ORIGINAL_LABELS)] + [
            (lambda f=f: f(ui), labels) for f, labels in modules]:
        require(tuple(ui.PASS) == completed, "Unexpected result ledger before group")
        reset_local_session(ui)
        # The review-heading preflight can scroll down. The original suite
        # starts with its own launch, so give it a genuine fresh cold start.
        if labels == ORIGINAL_LABELS:
            ui.verify_host_network()
            ui.shell("am", "force-stop", ui.PACKAGE)
        func()
        completed += labels
        require(tuple(ui.PASS) == completed, "Group case evidence mismatch")
        ui.verify_host_network()
    reset_local_session(ui)
    ui.verify_host_network()
    require(tuple(ui.PASS) == expected, "Final evidence mismatch")
    print("MWD_DRAFT_GENERATION_OFFLINE_UI_CASES_COMPLETE: 53/53; synthetic demo only", flush=True)
    return tuple(ui.PASS)


if __name__ == "__main__":
    raise SystemExit("Inactive draft; no standalone execution is permitted")
