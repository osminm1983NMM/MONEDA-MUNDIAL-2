#!/usr/bin/env python3
"""DRAFT: runtime acceptance of the frozen offline tracking DEMO with explicit network-feature preflight on a disposable AVD.
Not invoked by the app or an automated workflow. Requires separate owner approval.
"""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.monedamundial.app.reconcilelab"
AVD = "mwd_tracking_disposable"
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

def dump():
    for _ in range(3):
        try:
            shell("uiautomator", "dump", UI_XML, timeout=35)
            xml = adb("exec-out", "cat", UI_XML, timeout=15)[0]
            return ET.fromstring(xml)
        except (RuntimeError, ET.ParseError, subprocess.TimeoutExpired):
            time.sleep(1)
    raise RuntimeError("UI hierarchy unavailable; cannot certify runtime")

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
        if bounds(n) and any((q in s.casefold() if contains else q == s.casefold()) for s in labels(n)):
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
        for _ in range(18):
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
    root=seek("Monto en dólares")[0]
    field=next((n for n in root.iter("node") if n.get("class")=="android.widget.EditText" and n.get("package")==PACKAGE and bounds(n)),None)
    require(field is not None,"Editable amount not accessible")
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

def launch():
    component=shell("cmd","package","resolve-activity","--brief","-a","android.intent.action.MAIN","-c","android.intent.category.LAUNCHER",PACKAGE).splitlines()[-1]
    require(component.startswith(PACKAGE+"/"),"Launcher activity could not be resolved")
    output=shell("am","start","-W","-n",component,timeout=60)
    require("Status: ok" in output,"Activity failed to launch")
    time.sleep(3)
    visible("MONEDA MUNDIAL 2.0")
    visible("DEMO • OFFLINE")

def suite():
    launch()
    visible("DEMOSTRACIÓN: sin dinero real")
    result("Offline launch and synthetic-only banner")
    visible("Envío: USD 100.00")
    visible("Comisión: USD 2.00")
    visible("Total: USD 102.00")
    visible("Importe HNL cotizado (ficticio): HNL 2500.00")
    result("Default exact USD/HNL quote")
    edit_amount("0")
    visible("Introduce un monto válido")
    disabled("Calcular cotización DEMO")
    disabled("Siguiente estado simulado")
    result("Invalid amount blocks calculation and progression")
    tap("Restaurar monto cotizado")
    edit_amount("12.34")
    visible("Monto sin aplicar.",contains=True)
    disabled("Siguiente estado simulado")
    tap("Calcular cotización DEMO")
    visible("Envío: USD 12.34")
    visible("Total: USD 14.34")
    visible("Importe HNL cotizado (ficticio): HNL 308.50")
    result("Custom decimal quote and unapplied amount guard")
    tap("Siguiente estado simulado")
    visible("USD → HNL | Orden confirmada (DEMO)")
    visible("Eventos registrados en memoria: 1")
    result("Simulated confirmation")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobantes guardados: 1/20")
    tap("Guardar comprobante DEMO en memoria")
    visible("Este comprobante ya está guardado.")
    visible("Comprobantes guardados: 1/20")
    result("Receipt creation and duplicate prevention")
    tap("Siguiente estado simulado")
    visible("USD → HNL | Entrega simulada")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobante DEMO actualizado.")
    visible("Comprobantes guardados: 1/20")
    result("Simulated delivery and receipt update")
    tap("Siguiente estado simulado")
    visible("USD → HNL | Reembolso simulado")
    disabled("Siguiente estado simulado")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobante DEMO actualizado.")
    tap("Reembolso simulado (1)")
    visible("Sin validez financiera")
    result("Terminal simulated refund and receipt filter")
    tap("Cancelación")
    tap("Siguiente estado simulado")
    visible("USD → HNL | Orden cancelada")
    disabled("Siguiente estado simulado")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobantes guardados: 2/20")
    result("Cancellation on a separate synthetic order")
    tap("Vencimiento")
    tap("Siguiente estado simulado")
    visible("USD → HNL | Cotización vencida")
    disabled("Siguiente estado simulado")
    tap("Guardar comprobante DEMO en memoria")
    visible("Comprobantes guardados: 3/20")
    result("Expiry on a separate synthetic order")
    visible("Moneda Mundial Digital")
    visible("Reservas reales no verificadas; emisión y redención no autorizadas.")
    visible("Criptomoneda de valor variable (DEMO)")
    visible("Sin emisión autorizada ni precio de mercado verificado.")
    visible("Datos ficticios; no son saldos y no afectan las remesas.")
    result("Independent digital-asset boundaries")
    tap("English")
    visible("DEMO: no real money")
    visible("Quoted HNL amount (fictional): HNL 308.50")
    visible("Receipts in this session")
    visible("Variable-value cryptocurrency (DEMO)")
    tap("Español")
    visible("DEMOSTRACIÓN: sin dinero real")
    result("Language switch preserves fictional quote")
    shell("am","force-stop",PACKAGE)
    launch()
    visible("Envío: USD 100.00")
    visible("Comprobantes guardados: 0/20")
    result("Force-stop and relaunch reset session-only data")

def verify_disconnected_avd():
    # Called only after the existing hosted-runner, serial, AVD, boot and
    # fresh-APK identity guards. No physical device can reach this point.
    shell("cmd","connectivity","airplane-mode","enable")
    shell("svc","wifi","disable")
    features=shell("pm","list","features").splitlines()
    require(any(line.startswith("feature:") for line in features),"Android feature inventory unavailable")
    telephony_advertised=any(re.match(r"^feature:android\.hardware\.telephony(?:[.=]|$)",line) for line in features)
    def phone_status():
        state=shell("service","check","phone").strip()
        if state=="Service phone: found":
            return True
        if state=="Service phone: not found":
            return False
        raise RuntimeError("Unknown phone service state")
    has_phone=phone_status()
    if telephony_advertised and not has_phone:
        # Advertised telephony with missing service is not 'no telephony'.
        # Give the disposable system a bounded opportunity to settle.
        for _ in range(12):
            time.sleep(5)
            if phone_status():
                has_phone=True
                break
        require(has_phone,"Telephony advertised but phone service unavailable; refusing installation")
    if has_phone:
        shell("svc","data","disable")
        require(shell("settings","get","global","mobile_data")=="0","Mobile data not demonstrably disabled")
        print("NETWORK: phone service present; mobile data disabled",flush=True)
    else:
        require(not telephony_advertised,"Cannot establish absence of telephony")
        print("NETWORK: no advertised telephony and phone service absent; mobile data control not applicable",flush=True)
    time.sleep(2)
    require(shell("settings","get","global","airplane_mode_on")=="1","Airplane mode not active")
    require(shell("settings","get","global","wifi_on")=="0","Wi-Fi not disabled")
    conn=shell("dumpsys","connectivity",timeout=45)
    require(re.search(r"^\s*Active default network:\s*(?:none|null)\s*$",conn,flags=re.I|re.M) is not None,
            "Cannot establish absence of Android default network")
    # Even without a default network, reject potentially usable non-loopback
    # routes. If the platform hides routes or returns unknown output, fail.
    for family in ("-4","-6"):
        routes=shell("ip",family,"route","show","table","all").splitlines()
        for line in routes:
            fields=line.split()
            if not fields:
                continue
            if fields[0] in ("unreachable","blackhole","prohibit","throw"):
                continue
            if "dev" in fields:
                n=fields.index("dev")
                if n+1<len(fields) and fields[n+1]=="lo":
                    continue
            raise RuntimeError("Unexpected non-loopback route; refusing installation")
    print("NETWORK_PREFLIGHT_OK: airplane mode, Wi-Fi and applicable mobile data off; no active default network or usable non-loopback routes",flush=True)

def main():
    global SERIAL
    preflight_only=len(sys.argv)==3 and sys.argv[2]=="--preflight-only"
    require((preflight_only or len(sys.argv)==4) and sys.argv[1]=="MWD_TRACKING_NETWORK_PREFLIGHT_RUNTIME_AUTHORIZED",
            "Separate runtime authorization and preflight-only or APK path/hash required")
    require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted",
            "Only the disposable hosted runner is allowed")
    SERIAL=os.environ.get("ANDROID_SERIAL","")
    require(re.fullmatch(r"emulator-\d+",SERIAL),"Physical devices are forbidden")
    devices=run("adb","devices")[0].splitlines()[1:]
    require([line.split() for line in devices if line.strip()]==[[SERIAL,"device"]],
            "Exactly one online emulator must be attached")
    require(shell("getprop","ro.kernel.qemu")=="1","Not an emulator")
    require(adb("emu","avd","name")[0].splitlines()[0]==AVD,"Unexpected AVD; refusing installation")
    require(shell("getprop","sys.boot_completed")=="1","Emulator not booted")
    require(PACKAGE not in shell("pm","list","packages","-3"),"Package already present")
    # Do not install unless independent network feature/path checks pass.
    verify_disconnected_avd()
    if preflight_only:
        print("NETWORK_PREFLIGHT_BEFORE_BUILD_OK",flush=True)
        return
    apk=Path(sys.argv[2]).resolve(strict=True)
    tmp=Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    require(tmp in apk.parents and apk.name=="internal.apk" and apk.is_file(),"APK must be temporary internal build")
    require(re.fullmatch(r"[0-9a-f]{64}",sys.argv[3]),"Expected SHA-256 required")
    require(hashlib.sha256(apk.read_bytes()).hexdigest()==sys.argv[3],"APK integrity mismatch")
    installed=False
    try:
        out=adb("install",str(apk),timeout=180)[0]
        installed=True
        require(out.splitlines()[-1]=="Success","APK installation failed")
        require(shell("pm","path",PACKAGE).startswith("package:"),"Unexpected installed package")
        suite()
        require(len(PASS)==13,"Incomplete runtime suite")
    finally:
        shell("rm","-f",UI_XML,check=False)
        if installed:
            adb("uninstall",PACKAGE,timeout=60)
            require(PACKAGE not in shell("pm","list","packages","-3"),"Temporary package cleanup failed")
    print("MWD_TRACKING_RUNTIME_ACCEPTANCE_OK: 13/13 synthetic UI checks on disposable emulator only",flush=True)

if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        print(f"MWD_TRACKING_RUNTIME_NOT_ACCEPTED: {len(PASS)}/13 completed; {exc}",file=sys.stderr)
        sys.exit(1)
