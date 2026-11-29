#!/usr/bin/env python3
"""Run ONLY on a disposable, empty PostgreSQL database with the LAB schema.
Uses two independent psql connections and verifies actual lock contention.
No provider calls. Synthetic committed rows remain; discard the database afterward.
Connection comes from standard PG* environment variables, not command arguments.
"""
import os
import shutil
import subprocess
import uuid

if os.environ.get("MWD_DISPOSABLE_DB") != "YES" or not os.environ.get("PGDATABASE"):
    raise SystemExit("Set PGDATABASE and MWD_DISPOSABLE_DB=YES for a disposable database.")
if not shutil.which("psql"):
    raise SystemExit("psql is required.")
if (os.environ.get("PGHOST") != "127.0.0.1"
        or not os.environ["PGDATABASE"].startswith("mwd_disposable_")
        or os.environ.get("PGHOSTADDR", "127.0.0.1") != "127.0.0.1"
        or os.environ.get("PGSERVICE")):
    raise SystemExit("Refusing anything except an explicitly local disposable database.")

CMD = ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-w"]
def run(sql, check=True):
    r = subprocess.run(CMD, input=sql, text=True, capture_output=True, timeout=20)
    if check and r.returncode:
        raise RuntimeError("psql failed: " + r.stderr.strip())
    return r

guard = run("""
SELECT CASE WHEN
 EXISTS (SELECT 1 FROM mwd_financial_hosted.environment_guard
 WHERE environment='sandbox' AND NOT live_funds_enabled AND NOT provider_dispatch_enabled)
 AND NOT EXISTS (SELECT 1 FROM mwd_financial_hosted.multi_orders)
 AND NOT EXISTS (SELECT 1 FROM mwd_financial_hosted.multi_events)
 AND NOT EXISTS (SELECT 1 FROM mwd_financial_hosted.multi_journal)
 AND NOT EXISTS (SELECT 1 FROM mwd_financial_hosted.status_bindings)
 AND NOT EXISTS (SELECT 1 FROM mwd_financial_hosted.order_status_projection)
 THEN 'SAFE_EMPTY_LAB' ELSE 'STOP' END;
""").stdout.strip()
if guard != "SAFE_EMPTY_LAB":
    raise SystemExit("Refusing nonempty or non-sandbox database.")

a, b, event = (str(uuid.uuid4()) for _ in range(3))
create = lambda order, principal, fee, payout: (
    f"SELECT mwd_financial_hosted.multi_create('{order}',{principal},{fee},{payout});")
apply = lambda order, amount: (
    f"SELECT mwd_financial_hosted.multi_apply('{order}','{event}',"
    f"'funding_confirmed',{amount},NULL,NULL);")
if run(create(a,1000,100,25000)+create(b,2000,200,50000)).stdout.splitlines() != ["created","created"]:
    raise RuntimeError("Synthetic order creation failed")

# Connection A holds the actual event lock after inserting the first posting.
p = subprocess.Popen(CMD, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                     stderr=subprocess.PIPE, text=True, bufsize=1)
def send(sql):
    p.stdin.write(sql + "\n")
    p.stdin.flush()
try:
    send("BEGIN; SET LOCAL idle_in_transaction_session_timeout='30s'; " + apply(a,1100))
    if p.stdout.readline().strip() != "funded":
        raise RuntimeError("Worker A did not fund the synthetic order")
    # B must hit the lock timeout while A has not committed. Merely running
    # two sequential calls or seeing a fast duplicate is not contention evidence.
    blocked = run("\\set VERBOSITY verbose\nBEGIN; SET LOCAL lock_timeout='300ms'; "
                  + apply(a,1100) + " COMMIT;", check=False)
    if blocked.returncode == 0 or "55P03" not in blocked.stderr:
        raise RuntimeError("No confirmed lock contention (expected SQLSTATE 55P03)")
    print("PASS: second connection actually blocked on the in-flight event")
    send("COMMIT;\n\\echo COMMITTED")
    if p.stdout.readline().strip() != "COMMITTED":
        raise RuntimeError("Worker A commit not confirmed")
finally:
    if p.poll() is None:
        try:
            send("\\q")
            p.wait(timeout=5)
        except (BrokenPipeError, subprocess.TimeoutExpired):
            p.kill()
            p.wait()
    if p.stdin:
        p.stdin.close()
    if p.stdout:
        p.stdout.close()
    if p.stderr:
        p.stderr.close()

if run(apply(a,1100)).stdout.strip() != "duplicate":
    raise RuntimeError("Committed retry did not return duplicate")
conflict = run(apply(b,2200), check=False)
if conflict.returncode == 0 or "EVENT_ID_CONFLICT" not in conflict.stderr:
    raise RuntimeError("Cross-order event reuse was not rejected")
result = run(f"""
SELECT CASE WHEN
 (SELECT count(*) FROM mwd_financial_hosted.multi_events WHERE id='{event}')=1
 AND (SELECT count(*) FROM mwd_financial_hosted.multi_journal WHERE event_id='{event}')=1
 AND EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal
 WHERE event_id='{event}' AND order_id='{a}' AND currency='USD' AND cash=1100
 AND payable=-1100 AND bridge=0 AND revenue=0 AND expense=0)
 AND (SELECT state FROM mwd_financial_hosted.multi_orders WHERE id='{a}')='funded'
 AND (SELECT state FROM mwd_financial_hosted.multi_orders WHERE id='{b}')='awaiting_funding'
 THEN 'PASS' ELSE 'FAIL' END;
""").stdout.strip()
if result != "PASS":
    raise RuntimeError("Final ledger invariant failed")
print("PASS: committed replay, cross-order conflict and single balanced posting")
# Exercise the separate per-order lock with distinct payout event IDs.
# The first payout is intentionally uncommitted while the other attempts it.
fx_event, payout_event, rival_event = (str(uuid.uuid4()) for _ in range(3))
def event_sql(order, event_id, kind, usd="NULL", hnl="NULL", cost="NULL"):
    return (f"SELECT mwd_financial_hosted.multi_apply('{order}','{event_id}',"
            f"'{kind}',{usd},{hnl},{cost});")
if run(event_sql(a,fx_event,"fx_acquired",1000,25000,20)).stdout.strip() != "fx_acquired":
    raise RuntimeError("FX setup failed")
first = event_sql(a,payout_event,"payout_confirmed",hnl=25000)
rival = event_sql(a,rival_event,"payout_confirmed",hnl=25000)
p = subprocess.Popen(CMD, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                     stderr=subprocess.PIPE, text=True, bufsize=1)
try:
    send("BEGIN; SET LOCAL idle_in_transaction_session_timeout='30s'; " + first)
    if p.stdout.readline().strip() != "paid":
        raise RuntimeError("Worker A did not post the payout")
    blocked = run("\\set VERBOSITY verbose\nBEGIN; SET LOCAL lock_timeout='300ms'; "
                  + rival + " COMMIT;", check=False)
    if blocked.returncode == 0 or "55P03" not in blocked.stderr:
        raise RuntimeError("No confirmed contention for distinct payout event IDs")
    send("COMMIT;\n\\echo COMMITTED")
    if p.stdout.readline().strip() != "COMMITTED":
        raise RuntimeError("Payout commit not confirmed")
finally:
    if p.poll() is None:
        try:
            send("\\q")
            p.wait(timeout=5)
        except (BrokenPipeError, subprocess.TimeoutExpired):
            p.kill()
            p.wait()
    for stream in (p.stdin,p.stdout,p.stderr):
        if stream:
            stream.close()
if run(first).stdout.strip() != "duplicate":
    raise RuntimeError("Payout replay not idempotent")
denied = run(rival, check=False)
if denied.returncode == 0 or "INVALID_TRANSITION" not in denied.stderr:
    raise RuntimeError("A distinct second payout was not denied")
invariant = run(f"""
SELECT CASE WHEN
 (SELECT state FROM mwd_financial_hosted.multi_orders WHERE id='{a}')='paid'
 AND (SELECT count(*) FROM mwd_financial_hosted.multi_events
      WHERE order_id='{a}' AND kind='payout_confirmed')=1
 AND NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_events WHERE id='{rival_event}')
 AND (SELECT count(*) FROM mwd_financial_hosted.multi_journal WHERE event_id='{payout_event}')=2
 AND NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE event_id='{rival_event}')
 AND EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id='{a}' AND currency='USD'
 GROUP BY order_id HAVING sum(cash)=80 AND sum(payable)=0 AND sum(bridge)=0
 AND sum(revenue)=-100 AND sum(expense)=20)
 AND EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id='{a}' AND currency='HNL'
 GROUP BY order_id HAVING sum(cash)=0 AND sum(bridge)=0)
 THEN 'PASS' ELSE 'FAIL' END;
""").stdout.strip()
if invariant != "PASS":
    raise RuntimeError("Final payout invariant failed")
print("PASS: distinct payout events contend, second payout rejected, USD/HNL ledger balanced")

print("Discard the disposable database; synthetic fixtures were committed deliberately.")
