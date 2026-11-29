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
assert run(create(a,1000,100,25000)+create(b,2000,200,50000)).stdout.splitlines() == ["created","created"]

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
print("Discard the disposable database; synthetic fixtures were committed deliberately.")
