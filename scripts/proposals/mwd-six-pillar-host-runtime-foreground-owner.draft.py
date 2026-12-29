#!/usr/bin/env python3
"""DRAFT guest HOME and foreground owner diagnosis: unchanged 25 UI cases, exact installed APK identity.
Not invoked by the app or an automated workflow. Requires separate owner approval.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.monedamundial.app.reconcilelab"
AVD = "mwd_host_isolated_runtime"
UI_XML = "/data/local/tmp/mwd-tracking-ui.xml"
PASS = []
SERIAL = ""

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def run(*args, timeout=45, check=True):
    result = subprocess.run(args, text=True, capture_output=True, timeout=timeout)
    if check and result.returncode != 0:
        raise RuntimeError(f"{args[0]} failed ({result.returncode}): {result.stderr[:300]}")
    return result.stdout.strip(), result.returncode

def adb(*args, timeout=45, check=True):
    return run("adb", "-s", SERIAL, *args, timeout=timeout, check=check)

def shell(*args, **kwargs):
    return adb("shell", *args, **kwargs)[0]

def dump(attempts=3,deadline=None,evidence=None):
    def budget(seconds):
        if deadline is None:
            return seconds
        remaining=deadline-time.monotonic()
        require(remaining>0,"UI proof deadline exceeded")
        return min(seconds,remaining)
    for _ in range(attempts):
        stage="remove_stale"
        try:
            # Remove prior XML before asking Android for a new hierarchy.
            # A failed uiautomator dump must never reuse earlier evidence.
            shell("rm","-f",UI_XML,timeout=budget(10))
            stage="uiautomator"
            if evidence is None:
                shell("uiautomator","dump",UI_XML,timeout=budget(35))
            else:
                result=subprocess.run(["adb","-s",SERIAL,"shell","uiautomator","dump",UI_XML],
                                      text=True,encoding="utf-8",errors="replace",
                                      capture_output=True,timeout=budget(35))
                report=(result.stdout+"\n"+result.stderr).casefold()
                evidence["dump_returncode"]=result.returncode
                evidence["dump_idle_error"]="could not get idle state" in report
                evidence["dump_root_error"]="null root node" in report
                require(result.returncode==0,"UI dump command failed")
            stage="read_fresh_xml"
            xml=adb("exec-out","cat",UI_XML,timeout=budget(15))[0]
            stage="parse_fresh_xml"
            root=ET.fromstring(xml)
            require(root.tag=="hierarchy","Unexpected UI hierarchy root")
            if evidence is not None:
                evidence["dump_stage"]="parsed"
            return root
        except (RuntimeError,ET.ParseError,subprocess.TimeoutExpired) as exc:
            if evidence is not None:
                evidence["dump_stage"]=stage
                evidence["dump_error"]=("timeout" if isinstance(exc,subprocess.TimeoutExpired)
                    else "invalid_xml" if isinstance(exc,ET.ParseError) else "command_or_deadline")
            time.sleep(1 if deadline is None else min(1,max(0,deadline-time.monotonic())))
    raise RuntimeError("Fresh UI hierarchy unavailable; cannot certify runtime")


def labels(node):
    return [node.get("text", "").strip(), node.get("content-desc", "").strip()]

def bounds(node):
    nums = re.findall(r"\d+", node.get("bounds", ""))
    if len(nums) != 4:
        return None
    a,b,c,d = map(int, nums)
    return (a,b,c,d) if c > a and d > b else None

def find(root, phrase, *, contains=False):
    q = phrase.casefold()
    for n in root.iter("node"):
        if n.get("package") != PACKAGE:
            continue
        if not bounds(n):
            continue
        if phrase.startswith("id:"):
            wanted=phrase[3:]
            if n.get("resource-id") in (wanted, PACKAGE+":id/"+wanted):
                return n
        elif any((q in s.casefold() if contains else q == s.casefold()) for s in labels(n)):
            return n
    return None

def screen(root):
    sizes = [bounds(n) for n in root.iter("node") if n.get("package") == PACKAGE and bounds(n)]
    require(bool(sizes), "App not in foreground or no accessible nodes")
    return max(sizes, key=lambda b:(b[2]-b[0])*(b[3]-b[1]))

def swipe(root, direction):
    l,t,r,b = screen(root)
    x=(l+r)//2
    y1=t+(b-t)*3//4
    y2=t+(b-t)//4
    if direction == "up":
        y1,y2=y2,y1
    shell("input","swipe",str(x),str(y1),str(x),str(y2),"350")
    time.sleep(.4)

def seek(phrase, *, contains=False):
    # Search both directions because the native ScrollView exposes only visible nodes.
    for direction in ("down","up"):
        previous = None
        for _ in range(30):
            root=dump()
            node=find(root,phrase,contains=contains)
            if node is not None:
                return root,node
            fingerprint=ET.tostring(root)
            if fingerprint==previous:
                break
            previous=fingerprint
            swipe(root,direction)
    raise RuntimeError(f"Not visible: {phrase}")

def visible(phrase, *, contains=False):
    seek(phrase,contains=contains)

def target(root,node):
    parents={child:parent for parent in root.iter() for child in parent}
    cur=node
    while cur is not None and cur.get("package") == PACKAGE:
        if cur.get("clickable") == "true":
            return cur
        cur=parents.get(cur)
    return node

def tap(phrase):
    root,n=seek(phrase)
    n=target(root,n)
    require(n.get("enabled")=="true",f"Disabled control: {phrase}")
    l,t,r,b=bounds(n)
    shell("input","tap",str((l+r)//2),str((t+b)//2))
    time.sleep(.6)

def disabled(phrase):
    root,n=seek(phrase)
    require(target(root,n).get("enabled")=="false",f"Expected disabled: {phrase}")

def edit_amount(value):
    root,field=seek("id:mwd_remit_amount")
    require(field.get("class")=="android.widget.EditText","Amount ID is not an accessible editable field")
    l,t,r,b=bounds(field)
    shell("input","tap",str((l+r)//2),str((t+b)//2))
    shell("input","keyevent","KEYCODE_MOVE_END")
    shell("input","keyevent",*(["KEYCODE_DEL"]*12))
    shell("input","text",value)
    time.sleep(.5)
    # Only dismiss an active keyboard, not the foreground Activity.
    ims=shell("dumpsys","input_method")
    if re.search(r"(?:mInputShown|mIsInputViewShown)=true\b",ims):
        shell("input","keyevent","KEYCODE_BACK")
    time.sleep(.4)

def result(name):
    PASS.append(name)
    print(f"PASS {len(PASS):02}: {name}",flush=True)

def _launch_component(value):
    # Resolve only a single activity belonging to the isolated DEMO.
    if not re.fullmatch(re.escape(PACKAGE)+r"/(?:\.[A-Za-z_$][\w.$]*|[A-Za-z_$][\w.$]*)",value):
        return None
    pkg,activity=value.split("/",1)
    return pkg+"/"+(pkg+activity if activity.startswith(".") else activity)


def _resumed_launch_component(expected):
    # API 35 may expose topResumedActivity or mResumedActivity. Use the
    # top-resumed record when present and never match a mere historical task.
    out=shell("dumpsys","activity","activities",timeout=25)
    rows=[row for row in out.splitlines() if re.match(r"^\s*topResumedActivity\s*[:=]",row)]
    if not rows:
        rows=[row for row in out.splitlines() if re.match(r"^\s*mResumedActivity\s*[:=]",row)]
    found=[]
    for row in rows:
        match=re.search(r"\bu\d+\s+([^\s}]+/[^\s}]+)",row)
        if match:
            found.append(_launch_component(match.group(1)))
        else:
            found.append(None)
    return found==[expected]


def _launch_failure_evidence():
    # Collect only classifications, never raw logs, screenshots or guest data.
    verify_host_network()
    try:
        raw=adb("logcat","-d","-b","crash","-t","80",timeout=20)[0]
        own=bool(re.search(r"(?m)\bProcess:\s*"+re.escape(PACKAGE)+r"(?:,|\s|$)",raw))
        print("MWD_LAUNCH_CRASH_EVIDENCE "+json.dumps({
            "candidate_process_in_crash_buffer":own,
            "fatal_exception_marker":own and "FATAL EXCEPTION" in raw,
            "native_crash_marker":own and "Fatal signal" in raw
        },sort_keys=True),flush=True)
    except (RuntimeError,subprocess.TimeoutExpired):
        print("MWD_LAUNCH_CRASH_EVIDENCE_UNAVAILABLE",flush=True)



# Only fixed classifications are logged. No raw XML, unknown package names,
# window titles, or device data leave the isolated guest.
def _resolved_home_package():
    lines=shell("cmd","package","resolve-activity","--brief","-a",
                "android.intent.action.MAIN","-c","android.intent.category.HOME",
                timeout=30).splitlines()
    component=lines[-1].strip() if lines else ""
    match=re.fullmatch(r"([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)/[A-Za-z0-9_.$]+",component)
    require(match is not None and match[1]!=PACKAGE,"Unique disposable guest HOME package not resolved")
    return match[1]


def _package_role(package, home):
    if package==PACKAGE:return "candidate"
    if home and package==home:return "home"
    if package=="android":return "platform_dialog"
    if package=="com.android.systemui":return "system_ui"
    if package in ("com.google.android.permissioncontroller","com.android.permissioncontroller",
                   "com.android.packageinstaller","com.google.android.packageinstaller"):
        return "permission_or_installer"
    if package in ("com.google.android.setupwizard","com.android.provision"):
        return "setup"
    if package in ("com.google.android.gms","com.android.vending"):
        return "google_service"
    if package=="com.android.settings":return "settings"
    return "unknown" if package else "empty"


def _ui_roles(root,home):
    counts={}
    for n in root.iter("node"):
        role=_package_role(n.get("package",""),home)
        counts[role]=counts.get(role,0)+1
    return counts


def _platform_dialog_evidence(root):
    nodes=[n for n in root.iter("node") if n.get("package")=="android"]
    ids={n.get("resource-id","") for n in nodes}
    wait="android:id/aerr_wait" in ids
    close="android:id/aerr_close" in ids
    # Android's platform ANR control ID alone identifies a wait control, not
    # necessarily the candidate. Attribute only with the exact DEMO label too.
    name="Moneda Mundial DEMO - Candidata"
    candidate_named=any(name.casefold() in text.casefold() for n in nodes for text in labels(n))
    return {"platform_wait_control":wait,"platform_close_control":close,
            "candidate_label_in_platform_dialog":candidate_named,
            "candidate_anr_dialog":wait and close and candidate_named}


def _window_focus_roles(home):
    # The previous "dumpsys window windows" omitted focus records on API 35.
    # Prefer the complete window dump; use two bounded alternate sections only
    # if needed. A missing or ambiguous record stays unknown.
    for args in (("dumpsys","window"),("dumpsys","window","displays"),
                 ("dumpsys","window","windows")):
        try:
            out=shell(*args,timeout=20)
        except (RuntimeError,subprocess.TimeoutExpired):
            continue
        def roles(field):
            rows=[x for x in out.splitlines() if re.match(r"^\s*"+field+r"\s*[:=]",x)]
            result=[]
            for row in rows:
                if re.search(r"[:=]\s*null\s*$",row):
                    result.append("none");continue
                if PACKAGE in row and "Application Not Responding" in row:
                    result.append("candidate_anr_window");continue
                matches=re.findall(r"\b((?:[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+|android))/",row)
                categories={_package_role(x,home) for x in matches}
                result.append(next(iter(categories)) if len(categories)==1 else "unknown")
            return sorted(set(result))
        focus,app=roles("mCurrentFocus"),roles("mFocusedApp")
        if focus and focus!=["unknown"]:
            return {"window_focus":focus[0] if len(focus)==1 else "ambiguous",
                    "focused_app":app[0] if len(app)==1 else "ambiguous" if app else "unknown"}
    return {"window_focus":"unknown","focused_app":"unknown"}


def _guest_home_baseline():
    # No install until the already booted, network-restricted disposable guest
    # exposes its own resolved HOME hierarchy. Never dismiss or tap dialogs.
    verify_host_network()
    home=_resolved_home_package()
    deadline=time.monotonic()+90
    for attempt in range(1,4):
        if time.monotonic()>=deadline:break
        evidence={"attempt":attempt,"dump_stage":"not_attempted"}
        verify_host_network()
        try:
            root=dump(attempts=1,deadline=deadline,evidence=evidence)
            roles=_ui_roles(root,home)
            evidence["package_roles"]=roles
            evidence.update(_platform_dialog_evidence(root))
            visible_home=any(n.get("package")==home and bounds(n) for n in root.iter("node"))
            ready=visible_home and set(roles)<= {"home","system_ui","empty"}
        except (RuntimeError,subprocess.TimeoutExpired,ET.ParseError):
            ready=False
        print("MWD_GUEST_HOME_BASELINE_POLL "+json.dumps(evidence,sort_keys=True),flush=True)
        if ready and time.monotonic()<deadline:
            verify_host_network()
            print("MWD_GUEST_HOME_BASELINE_OK: fresh resolved HOME hierarchy; no unexpected package nodes",flush=True)
            return
        time.sleep(min(2,max(0,deadline-time.monotonic())))
    verify_host_network()
    print("MWD_GUEST_HOME_BASELINE_BLOCKED "+json.dumps(_window_focus_roles(home),sort_keys=True),flush=True)
    raise RuntimeError("Disposable guest HOME not proven clean before APK installation")


def _launch_ui_coverage(root,home):
    # Classifications only: no labels, screenshots, XML or unrelated package IDs
    # are emitted. The actual acceptance still requires exact ID + label + bounds.
    nodes=list(root.iter("node"))
    own=[n for n in nodes if n.get("package")==PACKAGE]
    def describe(identifier,expected):
        ids=[n for n in own if n.get("resource-id") in (identifier,PACKAGE+":id/"+identifier)]
        texts=[n for n in own if expected in labels(n)]
        return {"exact_id":bool(ids),"exact_label":bool(texts),
                "id_and_label_with_bounds":any(expected in labels(n) and bounds(n) for n in ids)}
    return {"nodes":len(nodes),"candidate_nodes":len(own),
            "candidate_nodes_with_bounds":sum(bool(bounds(n)) for n in own),
            "system_ui_nodes":sum(n.get("package")=="com.android.systemui" for n in nodes),
            "other_package_nodes":sum(bool(n.get("package")) and n.get("package")!=PACKAGE for n in nodes),
            "package_roles":_ui_roles(root,home),
            "platform_dialog":_platform_dialog_evidence(root),
            "title":describe("mwd_title","MONEDA MUNDIAL 2.0"),
            "offline_banner":describe("mwd_offline_banner","DEMO • OFFLINE")}


def _launch_window_and_js_evidence(home):
    # Read-only classifications; raw system/app logs are never emitted.
    verify_host_network()
    evidence=_window_focus_roles(home)
    try:
        power=shell("dumpsys","power",timeout=20)
        match=re.search(r"(?m)^\s*mWakefulness=(Awake|Asleep|Dreaming|Dozing)\s*$",power)
        evidence["wakefulness"]=match.group(1) if match else "unknown"
    except (RuntimeError,subprocess.TimeoutExpired):
        evidence["wakefulness"]="unavailable"
    try:
        raw=shell("pidof",PACKAGE,timeout=15,check=False)
        pid=raw.strip()
        evidence["single_candidate_pid"]=bool(re.fullmatch(r"[1-9][0-9]*",pid))
        if evidence["single_candidate_pid"]:
            out=adb("logcat","-d","-b","main","--pid="+pid,"-t","300",timeout=25)[0]
            evidence["react_native_js_marker"]=bool(re.search(r"\bReactNativeJS\b",out))
            evidence["js_error_marker"]=bool(re.search(r"(?i)(?:ReactNativeJS.*(?:TypeError|ReferenceError|Invariant Violation|SyntaxError|Error:)|JavascriptException)",out))
            evidence["bundle_error_marker"]=bool(re.search(r"(?i)(?:Unable to load script|Could not load JS bundle|Unable to load JS bundle)",out))
    except (RuntimeError,subprocess.TimeoutExpired):
        evidence["candidate_log_probe"]="unavailable"
    print("MWD_LAUNCH_WINDOW_JS_EVIDENCE "+json.dumps(evidence,sort_keys=True),flush=True)
    verify_host_network()


def launch():
    # One start request, then independent bounded foreground + fresh UI proof.
    # The software-emulated API 35 boot was slow; a wait timeout alone neither
    # proves an app crash nor permits credit for any of the existing 25 cases.
    verify_host_network()
    home=_resolved_home_package()
    lines=shell("cmd","package","resolve-activity","--brief","-a",
                "android.intent.action.MAIN","-c","android.intent.category.LAUNCHER",
                PACKAGE,timeout=45).splitlines()
    component=lines[-1].strip() if lines else ""
    expected=_launch_component(component)
    require(expected is not None,"Launcher activity could not be resolved")
    started=time.monotonic()
    try:
        result=subprocess.run(["adb","-s",SERIAL,"shell","am","start","-W","-n",component],
                              capture_output=True,text=True,encoding="utf-8",
                              errors="replace",timeout=180)
    except subprocess.TimeoutExpired:
        print("MWD_LAUNCH_COMMAND_EVIDENCE "+json.dumps({
            "status":"client_timeout","elapsed_s":round(time.monotonic()-started,1)
        }),flush=True)
        _launch_failure_evidence()
        raise RuntimeError("Launch command timed out; no UI cases credited")
    output=result.stdout+"\n"+result.stderr
    statuses=re.findall(r"(?im)^\s*Status:\s*([a-z]+)\s*$",output)
    status=statuses[0].lower() if len(statuses)==1 else "missing_or_ambiguous"
    explicit_error=bool(re.search(
        r"(?im)^\s*(?:Error(?:\s+type\s+\d+)?\s*:|Exception(?:\s+occurred)?\b|"
        r"(?:java\.lang\.)?SecurityException\b|Permission Denial\b|adb:.*(?:error|failed))",output))
    print("MWD_LAUNCH_COMMAND_EVIDENCE "+json.dumps({
        "returncode":result.returncode,"status":status if status in ("ok","timeout") else "other",
        "status_present_once":len(statuses)==1,"explicit_error":explicit_error,
        "elapsed_s":round(time.monotonic()-started,1)
    },sort_keys=True),flush=True)
    if result.returncode!=0 or explicit_error or status not in ("ok","timeout"):
        _launch_failure_evidence()
        raise RuntimeError("Launch command did not return an admissible status")
    deadline=time.monotonic()+240
    resumed=False
    title=False
    banner=False
    poll_count=0
    while time.monotonic()<deadline:
        poll_count+=1
        evidence={"poll":poll_count,"dump_stage":"not_attempted"}
        verify_host_network()
        try:
            resumed=_resumed_launch_component(expected)
            evidence["resumed_activity"]=resumed
            if resumed:
                root=dump(attempts=1,deadline=deadline,evidence=evidence)
                evidence.update(_launch_ui_coverage(root,home))
                title_node=find(root,"id:mwd_title")
                banner_node=find(root,"id:mwd_offline_banner")
                title=title_node is not None and "MONEDA MUNDIAL 2.0" in labels(title_node)
                banner=banner_node is not None and "DEMO • OFFLINE" in labels(banner_node)
                candidate_only=set(evidence["package_roles"])<={"candidate","system_ui","empty"}
                evidence["unexpected_window_package"]=not candidate_only
                ready=bool(title and banner and candidate_only and time.monotonic()<deadline and _resumed_launch_component(expected))
            else:
                ready=False
        except (RuntimeError,subprocess.TimeoutExpired,ET.ParseError):
            # A slow guest may not yet have rendered the hierarchy. The
            # isolation checks are deliberately outside this exception handler.
            ready=False
        print("MWD_LAUNCH_UI_POLL "+json.dumps(evidence,sort_keys=True),flush=True)
        if evidence.get("platform_dialog",{}).get("candidate_anr_dialog") is True:
            verify_host_network()
            print("MWD_CANDIDATE_ANR_DIALOG_BLOCKED: exact candidate label and platform ANR controls; no interaction",flush=True)
            _launch_failure_evidence()
            _launch_window_and_js_evidence(home)
            raise RuntimeError("Candidate ANR dialog observed; no runtime acceptance")
        if ready:
            verify_host_network()
            require(time.monotonic()<deadline,"Foreground proof exceeded deadline")
            print("MWD_LAUNCH_FOREGROUND_UI_OK "+json.dumps({
                "command_status":status,"resumed_activity":True,
                "fresh_title_and_offline_banner":True
            },sort_keys=True),flush=True)
            return
        time.sleep(min(3,max(0,deadline-time.monotonic())))
    print("MWD_LAUNCH_FOREGROUND_UI_BLOCKED "+json.dumps({
        "last_resumed":resumed,"title_seen":title,"offline_banner_seen":banner
    },sort_keys=True),flush=True)
    _launch_failure_evidence()
    _launch_window_and_js_evidence(home)
    raise RuntimeError("Exact foreground activity and fresh offline UI not proven within four minutes")


def id_text(identifier, phrase, *, contains=False):
    _,node=seek("id:"+identifier)
    q=phrase.casefold()
    require(any(q in s.casefold() if contains else q == s.casefold() for s in labels(node)),f"ID/text mismatch: {identifier}")

def tap_id(identifier):
    tap("id:"+identifier)

def disabled_id(identifier):
    disabled("id:"+identifier)

def accounting_zero():
    id_text("mwd_accounting_funding","Cobro ficticio: USD 0.00")
    id_text("mwd_accounting_refund","Reembolso ficticio (política del ejemplo): USD 0.00")
    id_text("mwd_accounting_net","Neto USD ficticio: USD 0.00")
    id_text("mwd_accounting_gross_hnl","Desembolso histórico bruto ficticio: HNL 0.00")

def suite():
    launch()
    id_text("mwd_title","MONEDA MUNDIAL 2.0")
    id_text("mwd_offline_banner","DEMO • OFFLINE")
    id_text("mwd_remit_banner","DEMOSTRACIÓN: sin dinero real")
    result("Offline launch and synthetic-only banner")
    id_text("mwd_remit_principal","Envío: USD 100.00")
    id_text("mwd_remit_fee","Comisión: USD 2.00")
    id_text("mwd_remit_total","Total: USD 102.00")
    id_text("mwd_remit_destination","Importe HNL cotizado (ficticio): HNL 2500.00")
    result("Default exact USD/HNL quote")
    _,amount_field=seek("id:mwd_remit_amount")
    require(amount_field.get("class")=="android.widget.EditText","Stable amount ID does not resolve to edit field")
    disabled_id("mwd_remit_calculate")
    disabled_id("mwd_remit_preset_100")
    result("Stable amount and control IDs with enforced disabled behavior")
    id_text("mwd_accounting_heading","Conciliación aritmética del ejemplo")
    accounting_zero()
    id_text("mwd_accounting_evidence_warning","Registros generados para este ejemplo.",contains=True)
    result("Quoted scenario has zero modeled financial records and clear evidence boundary")
    edit_amount("0")
    id_text("mwd_remit_amount_error","Introduce un monto válido")
    disabled_id("mwd_remit_calculate")
    disabled_id("mwd_remit_advance")
    result("Invalid amount blocks calculation and progression")
    tap_id("mwd_remit_restore_amount")
    edit_amount("12.34")
    id_text("mwd_remit_pending_amount","Monto sin aplicar.",contains=True)
    disabled_id("mwd_remit_advance")
    tap_id("mwd_remit_calculate")
    id_text("mwd_remit_principal","Envío: USD 12.34")
    id_text("mwd_remit_total","Total: USD 14.34")
    id_text("mwd_remit_destination","Importe HNL cotizado (ficticio): HNL 308.50")
    result("Custom decimal quote and unapplied amount guard")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Orden confirmada (DEMO)")
    id_text("mwd_remit_event_count","Eventos registrados en memoria: 1")
    accounting_zero()
    id_text("mwd_accounting_confirmation_warning","Confirmar no equivale a cobrar.")
    result("Simulated confirmation is not funding")
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 1/20")
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_message","Este comprobante ya está guardado.")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 1/20")
    result("Receipt creation and duplicate prevention")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Entrega simulada")
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_message","Comprobante DEMO actualizado.")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 1/20")
    result("Simulated delivery and receipt update")
    id_text("mwd_accounting_funding","Cobro ficticio: USD 14.34")
    id_text("mwd_accounting_refund","Reembolso ficticio (política del ejemplo): USD 0.00")
    id_text("mwd_accounting_net","Neto USD ficticio: USD 14.34")
    id_text("mwd_accounting_gross_hnl","Desembolso histórico bruto ficticio: HNL 308.50")
    result("Paid scenario keeps USD funding and HNL payout separate")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Reembolso simulado")
    disabled_id("mwd_remit_advance")
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_message","Comprobante DEMO actualizado.")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 1/20")
    tap_id("mwd_remit_filter_SIMULATED_REFUNDED")
    visible("sin validez financiera",contains=True)
    result("Terminal simulated refund and receipt filter")
    id_text("mwd_accounting_funding","Cobro ficticio: USD 14.34")
    id_text("mwd_accounting_refund","Reembolso ficticio (política del ejemplo): USD 14.34")
    id_text("mwd_accounting_net","Neto USD ficticio: USD 0.00")
    id_text("mwd_accounting_gross_hnl","Desembolso histórico bruto ficticio: HNL 308.50")
    id_text("mwd_accounting_recovery_warning","El reembolso USD del ejemplo no acredita recuperación del desembolso HNL.")
    result("Refund zeroes USD net without claiming HNL recovery")
    tap_id("mwd_remit_scenario_cancel")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Orden cancelada")
    disabled_id("mwd_remit_advance")
    accounting_zero()
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 2/20")
    result("Cancellation before confirmation on a separate synthetic order")
    tap_id("mwd_remit_scenario_cancel_confirmed")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Orden confirmada (DEMO)")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Orden cancelada")
    id_text("mwd_remit_event_count","Eventos registrados en memoria: 2")
    disabled_id("mwd_remit_advance")
    accounting_zero()
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 3/20")
    result("Cancellation after confirmation without modeled funding")
    tap_id("mwd_remit_scenario_expiry")
    tap_id("mwd_remit_advance")
    id_text("mwd_remit_status","USD → HNL | Cotización vencida")
    disabled_id("mwd_remit_advance")
    accounting_zero()
    tap_id("mwd_remit_receipt_save")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 4/20")
    result("Expiry on a separate synthetic order")
    _,ref=seek("id:mwd_remit_reference")
    ref_match=next((re.fullmatch(r"Referencia ficticia: (demo-[a-z0-9]{16,64})",label) for label in labels(ref) if label.startswith("Referencia ficticia: ")),None)
    require(ref_match is not None,"Synthetic reference unavailable")
    fixture_id=ref_match.group(1)
    tap_id("mwd_remit_filter_ALL")
    id_text("mwd_remit_remove_"+fixture_id,"Eliminar comprobante local "+fixture_id)
    tap_id("mwd_remit_remove_"+fixture_id)
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 3/20")
    id_text("mwd_remit_receipt_message","Comprobante local eliminado.")
    result("Unique synthetic receipt deletion leaves other receipts intact")
    id_text("mwd_stable_heading","Moneda Mundial Digital")
    id_text("mwd_stable_safety_notice","Reservas reales no verificadas; emisión y redención no autorizadas.")
    id_text("mwd_variable_heading","Criptomoneda de valor variable (DEMO)")
    id_text("mwd_variable_safety_notice","Sin emisión autorizada ni precio de mercado verificado.")
    id_text("mwd_assets_safety_notice","Datos ficticios; no son saldos y no afectan las remesas.")
    result("Independent digital-asset boundaries")
    id_text("mwd_pay_demo_heading","Moneda Mundial Pay")
    visible("Borrador por correo (crédito ficticio): MWD 25.00",contains=True)
    id_text("mwd_pay_demo_notice","Destinatario no verificado. No se envía ningún pago.")
    result("Pay displays fictional draft with no verified recipient or payment")
    id_text("mwd_nexus_demo_heading","Moneda Mundial Nexus")
    visible("Solicitud ficticia: USD 75.00",contains=True)
    visible("Aportes propuestos: USD 65.00",contains=True)
    visible("Monto aún sin cubrir: USD 10.00",contains=True)
    id_text("mwd_nexus_demo_notice","Sin consentimiento real, fondos reservados ni cobros.")
    result("Nexus shows conserved synthetic request allocation and no real consent or funds")
    id_text("mwd_intelligence_demo_heading","MW Intelligence")
    visible("Meta pendiente ficticia: USD 1000.00",contains=True)
    visible("Ahorro mensual del ejemplo: USD 200.00",contains=True)
    visible("Meses del ejemplo: 5",contains=True)
    id_text("mwd_intelligence_demo_notice","Simulación ilustrativa; no asesoría personal ni acciones automáticas.")
    result("Intelligence shows illustrative goal and monthly calculation without automatic action")
    tap_id("mwd_remit_language")
    id_text("mwd_remit_banner","DEMO: no real money")
    id_text("mwd_remit_destination","Quoted HNL amount (fictional): HNL 308.50")
    id_text("mwd_remit_receipts","Receipts in this session")
    id_text("mwd_variable_heading","Variable-value cryptocurrency (DEMO)")
    id_text("mwd_pay_demo_heading","Moneda Mundial Pay")
    visible("Email draft (fictional credit): MWD 25.00",contains=True)
    id_text("mwd_pay_demo_notice","Recipient not verified. No payment is sent.")
    result("Pay English preview preserves amount and no-payment guard")
    id_text("mwd_nexus_demo_heading","Moneda Mundial Nexus")
    visible("Fictional request: USD 75.00",contains=True)
    visible("Proposed contributions: USD 65.00",contains=True)
    visible("Uncovered amount: USD 10.00",contains=True)
    id_text("mwd_nexus_demo_notice","No real consent, reserved funds or charges.")
    result("Nexus English preview preserves separate USD amounts and consent boundary")
    id_text("mwd_intelligence_demo_heading","MW Intelligence")
    visible("Fictional remaining goal: USD 1000.00",contains=True)
    visible("Example monthly savings: USD 200.00",contains=True)
    visible("Example months: 5",contains=True)
    id_text("mwd_intelligence_demo_notice","Illustrative simulation; no personal advice or automatic actions.")
    result("Intelligence English preview preserves fictional assumptions and action guard")
    tap_id("mwd_remit_language")
    id_text("mwd_remit_banner","DEMOSTRACIÓN: sin dinero real")
    result("Language switch preserves fictional quote and stable IDs")
    shell("am","force-stop",PACKAGE)
    launch()
    id_text("mwd_remit_principal","Envío: USD 100.00")
    id_text("mwd_remit_receipt_count","Comprobantes guardados: 0/20")
    result("Force-stop and relaunch reset session-only data")

def verify_private_tmpfs_mounts():
    # Open each actual visible directory and match its kernel mount ID to
    # /proc/self/mountinfo. Unlike a path-only findmnt query, this does not
    # confuse an overmounted directory with older hidden records.
    expected={
        "/tmp": ({"rw","nosuid","nodev","noexec"},{"ro"}),
        "/run": ({"rw","nosuid","nodev","noexec"},{"ro"}),
        "/dev": ({"ro","nosuid","noexec"},{"rw","nodev"}),
        "/dev/shm": ({"rw","nosuid","nodev","noexec"},{"ro"}),
    }
    require(hasattr(os,"O_PATH") and hasattr(os,"O_NOFOLLOW"),"Kernel mount identity unavailable")
    ids=set()
    for mount,(required_flags,forbidden_flags) in expected.items():
        require(os.path.realpath(mount)==mount,"Unexpected symlink in private mount path: "+mount)
        fd=os.open(mount,os.O_PATH|os.O_DIRECTORY|os.O_NOFOLLOW|os.O_CLOEXEC)
        try:
            info=Path(f"/proc/self/fdinfo/{fd}").read_text()
            match=re.search(r"^mnt_id:\s+(\d+)\s*$",info,re.M)
            require(match is not None,"Cannot prove visible mount identity: "+mount)
            mount_id=match.group(1)
            rows=[]
            for line in Path("/proc/self/mountinfo").read_text().splitlines():
                left,separator,right=line.partition(" - ")
                if not separator:
                    continue
                fields=left.split()
                if fields and fields[0]==mount_id:
                    rows.append((fields,right.split()))
            require(len(rows)==1,"Visible mount identity not unique: "+mount)
            left,right=rows[0]
            require(len(left)>=6 and len(right)>=3,"Malformed mount evidence: "+mount)
            actual_device=os.fstat(fd).st_dev
            opts=set(left[5].split(","))
            propagation_private=not any(x.startswith(("shared:","master:","propagate_from:")) for x in left[6:])
            proof={
                "path":mount,"type_is_tmpfs":right[0]=="tmpfs",
                "mountpoint_matches":left[4]==mount,"root_is_slash":left[3]=="/",
                "device_matches":left[2]==f"{os.major(actual_device)}:{os.minor(actual_device)}",
                "required_flags":required_flags<=opts,
                "forbidden_flags_absent":not (forbidden_flags&opts),
                "private_propagation":propagation_private,
                "distinct_mount":mount_id not in ids
            }
            print("MWD_VISIBLE_PRIVATE_MOUNT "+json.dumps(proof,sort_keys=True),flush=True)
            require(all(v for k,v in proof.items() if k!="path"),"Visible private tmpfs proof failed: "+mount)
            ids.add(mount_id)
        finally:
            os.close(fd)
    require(len(ids)==len(expected),"Private mounts not distinct")

def verify_host_network(require_processes=True):
    # Independent host-level guard validated by diagnostic run 51989178343.
    # This does not certify a guest telephony service or replace a production security review.
    require(os.getuid()!=0,"Runtime requires an unprivileged host process")
    for kind,env in (("net","MWD_PARENT_NET"),("mnt","MWD_PARENT_MNT")):
        parent=os.environ.get(env,"")
        require(re.fullmatch(kind+r":\[\d+\]",parent),"Missing parent namespace identity")
        require(os.readlink("/proc/self/ns/"+kind)!=parent,"Host namespace not private")
    require(run("findmnt","-n","-o","PROPAGATION","--target","/")[0]=="private","Mount propagation is not private")
    verify_private_tmpfs_mounts()
    status=Path("/proc/self/status").read_text()
    require(re.search(r"^NoNewPrivs:\s+1$",status,re.M) is not None,"NoNewPrivs missing")
    for field in ("CapInh","CapPrm","CapEff","CapBnd","CapAmb"):
        require(re.search(r"^"+field+r":\s+0+$",status,re.M) is not None,"Host capability not empty")
    interfaces=[line.split(":")[0].strip() for line in Path("/proc/net/dev").read_text().splitlines()[2:] if line.strip()]
    require(interfaces==["lo"] and sorted(os.listdir("/sys/class/net"))==["lo"],"Host has non-loopback interface")
    require(all(row.split()[0]=="lo" for row in Path("/proc/net/route").read_text().splitlines()[1:] if row.strip()),
            "Host IPv4 route is not loopback")
    require(all(row.split()[-1]=="lo" for row in Path("/proc/net/ipv6_route").read_text().splitlines() if row.strip()),
            "Host IPv6 route is not loopback")
    for fd in Path("/proc/self/fd").iterdir():
        try: target=os.readlink(fd)
        except FileNotFoundError: continue
        require(not target.startswith("socket:"),"Inherited host socket")
    if require_processes:
        for name in ("MWD_EMULATOR_PID","MWD_ADB_PID"):
            pid=os.environ.get(name,"")
            require(re.fullmatch(r"\d+",pid),"Missing emulator/ADB identity")
            for kind in ("net","mnt"):
                require(os.readlink("/proc/"+pid+"/ns/"+kind)==os.readlink("/proc/self/ns/"+kind),
                        "Emulator or ADB outside private namespace")
        print("SIX_PILLAR_HOST_ISOLATION_GUARD_OK",flush=True)
    else:
        print("MWD_MOUNT_DIAGNOSTIC_HOST_BOUNDARY_OK",flush=True)

def verify_disconnected_avd():
    # Host isolation is independently repeated before every install attempt.
    verify_host_network()
    shell("cmd","connectivity","airplane-mode","enable")
    shell("svc","wifi","disable")
    phone=shell("service","check","phone")
    require(phone in ("Service phone: found","Service phone: not found"),"Unexpected phone service status")
    if phone=="Service phone: found":
        shell("svc","data","disable")
        require(shell("settings","get","global","mobile_data")=="0","Mobile data not demonstrably disabled")
    time.sleep(2)
    require(shell("settings","get","global","airplane_mode_on")=="1","Airplane mode not active")
    require(shell("settings","get","global","wifi_on")=="0","Wi-Fi not disabled")
    # An emulator may still advertise a virtual guest route while its host
    # namespace has no external interface or route. Do not infer radio status
    # from the host check; explicitly record the missing phone service.
    print("SIX_PILLAR_GUEST_RESTRICTIONS_OK: airplane=1 wifi=0 phone="+("present" if phone.endswith(": found") else "unavailable"),flush=True)
    verify_host_network()

def package_is_present():
    return ("package:"+PACKAGE) in shell("pm","list","packages","-3").splitlines()


def install_with_evidence(apk, expected_digest):
    # Do not infer success from a single output stream. Capture bounded,
    # JSON-escaped evidence and require the package manager's independent proof.
    verify_host_network()
    require(not package_is_present(),"Package already present before install")
    command=["adb","-s",SERIAL,"install",str(apk)]
    def bounded(value):
        if isinstance(value,bytes):value=value.decode("utf-8",errors="replace")
        return (value or "")[-1400:]
    try:
        result=subprocess.run(command,text=True,encoding="utf-8",errors="replace",
                              capture_output=True,timeout=180)
    except subprocess.TimeoutExpired as exc:
        print("MWD_APK_INSTALL_EVIDENCE "+json.dumps({
            "status":"timeout","stdout":bounded(exc.stdout),"stderr":bounded(exc.stderr)
        },ensure_ascii=True),flush=True)
        raise RuntimeError("APK installation timed out")
    stdout=result.stdout.strip()
    stderr=result.stderr.strip()
    output=stdout.splitlines()+stderr.splitlines()
    explicit_success=any(line.strip()=="Success" for line in output)
    explicit_failure=any(re.search(r"(?:Failure\s*\[|INSTALL_FAILED|INSTALL_PARSE_FAILED|^Error:|^adb: .*failed)",line,re.I) for line in output)
    print("MWD_APK_INSTALL_EVIDENCE "+json.dumps({
        "returncode":result.returncode,"success_line":explicit_success,
        "failure_line":explicit_failure,"stdout":bounded(stdout),"stderr":bounded(stderr)
    },ensure_ascii=True),flush=True)
    require(result.returncode==0 and not explicit_failure,"Installer reported failure")
    verify_host_network()
    require(package_is_present(),"Expected package absent after install")
    paths=shell("pm","path",PACKAGE).splitlines()
    require(len(paths)==1 and paths[0].startswith("package:"),"Expected one installed base APK")
    base=paths[0].removeprefix("package:")
    require(re.fullmatch(r"/data/app/[A-Za-z0-9_~+./=-]+/base\.apk",base) is not None
            and ".." not in base.split("/"),"Unexpected installed APK path")
    # Read-only verification of actual installed bytes; no root, transfer or
    # retained APK. Even without an explicit Success line, require exact hash.
    installed_hash=shell("sha256sum",base,timeout=120).split()
    require(len(installed_hash)>=1 and installed_hash[0]==expected_digest,
            "Installed base APK SHA-256 mismatch or unavailable")
    print("MWD_INSTALLED_APK_IDENTITY_OK: exact SHA-256 and new package verified; explicit_success="+
          str(explicit_success).lower(),flush=True)
    verify_host_network()


def main():
    global SERIAL
    if len(sys.argv)==3 and sys.argv[1]=="MWD_SIX_PILLAR_MOUNT_DIAGNOSTIC_AUTHORIZED" and sys.argv[2]=="--mount-proof-only":
        require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted",
                "Only the disposable hosted runner is allowed")
        verify_host_network(require_processes=False)
        print("MWD_MOUNT_PROOF_DIAGNOSTIC_OK: no ADB, APK, install or UI cases",flush=True)
        return
    preflight_only=len(sys.argv)==3 and sys.argv[2]=="--preflight-only"
    require((preflight_only or len(sys.argv)==4) and sys.argv[1]=="MWD_SIX_PILLAR_INSTALL_EVIDENCE_RUNTIME_AUTHORIZED",
            "Separate runtime authorization and preflight-only or APK path/hash required")
    require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted",
            "Only the disposable hosted runner is allowed")
    SERIAL=os.environ.get("ANDROID_SERIAL","")
    require(re.fullmatch(r"emulator-\d+",SERIAL),"Physical devices are forbidden")
    verify_host_network()
    devices=run("adb","devices")[0].splitlines()[1:]
    require([line.split() for line in devices if line.strip()]==[[SERIAL,"device"]],
            "Exactly one online emulator must be attached")
    require(shell("getprop","ro.kernel.qemu")=="1","Not an emulator")
    require(adb("emu","avd","name")[0].splitlines()[0]==AVD,"Unexpected alternate AVD")
    require(shell("getprop","sys.boot_completed")=="1","Emulator not booted")
    require(shell("getprop","ro.build.version.sdk")=="35","Unexpected Android API level")
    require(not package_is_present(),"Package already present")
    # No APK installation unless the new independent host and guest gates are verified.
    verify_disconnected_avd()
    if preflight_only:
        print("INTEGRATED_NETWORK_PREFLIGHT_BEFORE_BUILD_OK",flush=True)
        return
    apk=Path(sys.argv[2]).resolve(strict=True)
    tmp=Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    require(tmp in apk.parents and apk.name=="internal.apk" and apk.is_file(),"APK must be temporary internal build")
    require(re.fullmatch(r"[0-9a-f]{64}",sys.argv[3]),"Expected SHA-256 required")
    require(hashlib.sha256(apk.read_bytes()).hexdigest()==sys.argv[3],"APK integrity mismatch")
    try:
        _guest_home_baseline()
        install_with_evidence(apk,sys.argv[3])
        suite()
        verify_host_network()
        require(len(PASS)==25,"Incomplete integrated runtime suite")
    finally:
        verify_host_network()
        shell("rm","-f",UI_XML,check=False)
        # Handle successful, partial and failed attempts; do not uninstall an
        # absent package or suppress evidence of unexpected residual state.
        if package_is_present():
            adb("uninstall",PACKAGE,timeout=60)
        require(not package_is_present(),"Temporary package cleanup failed")
        verify_host_network()
    verify_host_network()
    print("MWD_SIX_PILLAR_HOST_RUNTIME_ACCEPTANCE_OK: 25/25 synthetic UI checks on disposable emulator only",flush=True)

if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        print(f"MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED: {len(PASS)}/25 completed; {exc}",file=sys.stderr)
        sys.exit(1)
