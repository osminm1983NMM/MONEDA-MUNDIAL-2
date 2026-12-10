#!/usr/bin/env python3
"""Opt-in differential audit fixture. Synthetic data, local PostgreSQL 17 only.

Provision a NEW disposable local database named mwd_accounting_audit_fixture,
with database comment MWD_DISPOSABLE_ACCOUNTING_AUDIT_20261210.
Never use a hosted instance. Leaves synthetic fixture in the disposable database.
Default: psql on PATH and a local Unix socket at /var/run/postgresql.
Optional: --docker-image postgres:17 uses an already installed official image,
creates its own network-isolated container, and removes it and its anonymous volume.
No image download, external database or host filesystem mount.
Run only after explicit test authorization:
  python3 scripts/tests/demo-accounting-audit-differential.py --authorized
"""
import argparse
import os
from pathlib import Path
import subprocess
from contextlib import contextmanager
import re
import time
import uuid

ROOT = Path(__file__).resolve().parents[2]
DATABASE = "mwd_accounting_audit_fixture"
MARKER = "MWD_DISPOSABLE_ACCOUNTING_AUDIT_20261210"

SETUP = """
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'mwd_accounting_audit_fixture'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()), 'pg_database')
    IS DISTINCT FROM 'MWD_DISPOSABLE_ACCOUNTING_AUDIT_20261210'
 OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname IN ('auth','storage','mwd_finance_private','mwd_swap_private'))
 OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public')
 THEN RAISE EXCEPTION 'EMPTY_LOCAL_DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $guard$;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA mwd_swap_private;
CREATE TABLE public.mwd_wallets(user_id text PRIMARY KEY);
CREATE TABLE mwd_finance_private.ledger_accounts(id int PRIMARY KEY,account_code text,owner_user_id text,currency_code text,account_type text);
-- Constraints intentionally relaxed to exercise detection of corrupted fixtures.
CREATE TABLE mwd_finance_private.ledger_transactions(id int PRIMARY KEY,external_reference text,transaction_kind text,currency_code text,status text);
CREATE TABLE mwd_finance_private.ledger_entries(transaction_id int,account_id int,entry_side text,amount_minor bigint);
CREATE TABLE mwd_finance_private.demo_transfer_reconciliation_v1(structurally_valid boolean,difference_cents bigint);
CREATE TABLE mwd_finance_private.ledger_balance_check(total_debits bigint,total_credits bigint,entry_count int);
CREATE TABLE mwd_finance_private.demo_ledger_alerts_v1(alert_status text);
CREATE TABLE mwd_finance_private.demo_wallet_opening_audit_v1(audit_status text,difference_from_default_cents bigint);
CREATE TABLE mwd_finance_private.demo_wallet_reconciliation_v1(reconciliation_status text);
CREATE TABLE mwd_swap_private.demo_quotes(id int PRIMARY KEY,user_id text,status text,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,stable_per_coin numeric);
CREATE TABLE mwd_swap_private.demo_conversions(id int PRIMARY KEY,quote_id int,user_id text,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,stable_per_coin numeric);
CREATE TABLE mwd_swap_private.demo_journal(conversion_id int,asset_code text,account_type text,delta_micro bigint);
COMMIT;
"""

# Synthetic positive controls only: the five finance views are modeled by
# fixture tables. Their PASS does not certify the real view definitions.
POSITIVE = """
BEGIN;
INSERT INTO public.mwd_wallets VALUES ('P');
INSERT INTO mwd_finance_private.ledger_accounts VALUES
(1,'MWD-DEMO-ISSUANCE-OPENING',NULL,'MWD','suspense'),
(2,'MWD-DEMO-USER-P','P','MWD','customer_liability');
INSERT INTO mwd_finance_private.ledger_transactions VALUES
(1,'mwd-demo-opening:P','demo_opening','MWD','posted');
INSERT INTO mwd_finance_private.ledger_entries VALUES
(1,1,'debit',1000000),(1,2,'credit',1000000);
INSERT INTO mwd_finance_private.demo_transfer_reconciliation_v1 VALUES (true,0);
INSERT INTO mwd_finance_private.ledger_balance_check VALUES (100,100,2);
INSERT INTO mwd_finance_private.demo_ledger_alerts_v1 VALUES ('ok');
INSERT INTO mwd_finance_private.demo_wallet_opening_audit_v1 VALUES ('matches_configured_default',0);
INSERT INTO mwd_finance_private.demo_wallet_reconciliation_v1 VALUES ('opening_balance_independently_verified');
INSERT INTO mwd_swap_private.demo_quotes VALUES
(1,'P','executed','COIN','STABLE',100,195,5,2),
(2,'P','executed','STABLE','COIN',200,98,2,2);
INSERT INTO mwd_swap_private.demo_conversions VALUES
(1,1,'P','COIN','STABLE',100,195,5,2),
(2,2,'P','STABLE','COIN',200,98,2,2);
INSERT INTO mwd_swap_private.demo_journal VALUES
(1,'COIN','user',-100),(1,'COIN','sandbox_pool',100),
(1,'STABLE','sandbox_pool',-195),(1,'STABLE','user',195),
(2,'STABLE','user',-200),(2,'STABLE','sandbox_pool',200),
(2,'COIN','sandbox_pool',-98),(2,'COIN','user',98);
COMMIT;
"""

CLEAR_POSITIVE = """
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'mwd_accounting_audit_fixture'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()), 'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_ACCOUNTING_AUDIT_20261210'
 OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname IN ('auth','storage'))
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $guard$;
TRUNCATE public.mwd_wallets,
mwd_finance_private.ledger_accounts,mwd_finance_private.ledger_transactions,
mwd_finance_private.ledger_entries,mwd_finance_private.demo_transfer_reconciliation_v1,
mwd_finance_private.ledger_balance_check,mwd_finance_private.demo_ledger_alerts_v1,
mwd_finance_private.demo_wallet_opening_audit_v1,mwd_finance_private.demo_wallet_reconciliation_v1,
mwd_swap_private.demo_quotes,mwd_swap_private.demo_conversions,mwd_swap_private.demo_journal;
COMMIT;
"""

DATA = """
BEGIN;
INSERT INTO public.mwd_wallets VALUES ('A'),('B'),('C'),('D');
INSERT INTO mwd_finance_private.ledger_balance_check VALUES
(100,100,2),(NULL,NULL,2),(0,0,2),(100,100,NULL),(100,99,2),(100,100,1);
INSERT INTO mwd_finance_private.ledger_accounts VALUES
(1,'MWD-DEMO-ISSUANCE-OPENING',NULL,'MWD','suspense'),
(2,'MWD-DEMO-USER-A','A','MWD','customer_liability'),
(3,'MWD-DEMO-USER-C','C','MWD','customer_liability'),
(4,'MWD-DEMO-USER-D','D','MWD','customer_liability');
INSERT INTO mwd_finance_private.ledger_transactions VALUES
(1,'mwd-demo-opening:A','demo_opening','MWD','posted'),
(2,'mwd-demo-opening:C','demo_opening','MWD','posted'),
(3,'mwd-demo-opening:C','demo_opening','MWD','posted'),
(4,'mwd-demo-opening:D','demo_opening','MWD','draft'),
(5,'mwd-demo-opening:missing','demo_opening','MWD','posted');
INSERT INTO mwd_finance_private.ledger_entries VALUES
(1,1,'debit',1000000),(1,2,'credit',1000000),
(2,1,'debit',1000000),(2,3,'credit',1000000),
(3,1,'debit',1000000),(3,3,'credit',1000000),
(4,1,'debit',1000000),(4,4,'credit',1000000);
INSERT INTO mwd_swap_private.demo_quotes VALUES
(1,'A','executed','COIN','DIGITAL',100,200,0,2),
(2,'A','executed','DIGITAL','COIN',200,100,0,2),
(3,'A','quoted','COIN','DIGITAL',100,200,0,2),
(4,'A','executed','COIN','DIGITAL',100,200,0,2),
(5,'A','quoted','COIN','DIGITAL',100,200,0,2),
(6,'A','executed','DIGITAL','COIN',200,100,0,2),
(7,'A','executed','COIN','DIGITAL',100,200,0,2),
(8,'A','executed','COIN','DIGITAL',100,200,0,2),
(9,'A','executed','DIGITAL','COIN',200,100,0,2);
INSERT INTO mwd_swap_private.demo_conversions VALUES
(1,1,'A','COIN','DIGITAL',100,200,0,2),
(2,2,'B','DIGITAL','COIN',201,100,0,2),
(3,3,'A','COIN','DIGITAL',100,200,0,2),
(4,1,'A','COIN','DIGITAL',100,200,0,2),
(5,999,'A','COIN','DIGITAL',100,200,0,2),
(6,6,'A','DIGITAL','COIN',200,100,0,2),
(7,7,'A','COIN','DIGITAL',100,200,0,2),
(8,8,'A','COIN','DIGITAL',100,200,0,2),
(9,9,'A','DIGITAL','COIN',200,100,0,2);
INSERT INTO mwd_swap_private.demo_journal VALUES
(1,'COIN','user',-100),(1,'COIN','sandbox_pool',100),(1,'DIGITAL','sandbox_pool',-200),(1,'DIGITAL','user',200),
(2,'COIN','sandbox_pool',-100),(2,'COIN','user',100),(2,'COIN','user',-200),(2,'COIN','sandbox_pool',200),
(3,'COIN','user',-100),(3,'COIN','sandbox_pool',100),(3,'DIGITAL','sandbox_pool',NULL),(3,'DIGITAL','user',0),
(4,'COIN','user',-100),(4,'COIN','sandbox_pool',100),(4,'DIGITAL','sandbox_pool',-200),(4,'DIGITAL','user',200),
(6,'DIGITAL','user',-200),(6,'DIGITAL','sandbox_pool',200),(6,'COIN','sandbox_pool',-100),(6,'COIN','user',100),
(7,'COIN','user',-100),(7,'COIN','sandbox_pool',100),(7,'OTHER','sandbox_pool',-200),(7,'OTHER','user',200),
-- Balanced but incorrect amounts.
(8,'COIN','user',-99),(8,'COIN','sandbox_pool',99),(8,'DIGITAL','sandbox_pool',-200),(8,'DIGITAL','user',200),
-- Correct magnitudes but reversed accounts on the input leg.
(9,'DIGITAL','sandbox_pool',-200),(9,'DIGITAL','user',200),(9,'COIN','sandbox_pool',-100),(9,'COIN','user',100),
(999,'COIN','user',1),(NULL,'COIN','user',1);
COMMIT;
"""


DOCKER = ["docker", "--host", "unix:///var/run/docker.sock"]
CONTAINER = None


def docker(*args, input_text=None, timeout=30):
    env = {k: v for k, v in os.environ.items()
           if not k.startswith(("DOCKER_", "PG"))}
    return subprocess.run(DOCKER + list(args), input=input_text, text=True,
                          capture_output=True, env=env, timeout=timeout, check=True).stdout


@contextmanager
def isolated_container(image):
    global CONTAINER
    if not re.fullmatch(r"postgres:17(?:\\.\\d+)?", image):
        raise ValueError("Use a locally installed official PostgreSQL 17 image tag")
    image_id = docker("image", "inspect", "--format", "{{.Id}}", image).strip()
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", image_id):
        raise ValueError("Unexpected local image identifier")
    name = "mwd-accounting-" + uuid.uuid4().hex
    container = docker("create", "--pull", "never", "--network", "none",
                       "--name", name, "--env", "POSTGRES_HOST_AUTH_METHOD=trust",
                       "--env", "POSTGRES_DB=" + DATABASE, image_id,
                       "postgres", "-c", "listen_addresses=").strip()
    if not re.fullmatch(r"[0-9a-f]{64}", container):
        raise ValueError("Unexpected container identifier; inspect local Docker")
    try:
        CONTAINER = container
        docker("start", container)
        deadline = time.monotonic() + 60
        while True:
            try:
                # Wait for the final server, not the entrypoint's temporary init server.
                if docker("exec", container, "cat", "/proc/1/comm").strip() == "postgres":
                    docker("exec", container, "pg_isready", "-q", "-h",
                           "/var/run/postgresql", "-U", "postgres", "-d", DATABASE)
                    break
            except subprocess.CalledProcessError:
                pass
            if time.monotonic() >= deadline:
                raise TimeoutError("Disposable PostgreSQL did not become ready")
            time.sleep(1)
        # This marker is created only in the container just provisioned here.
        psql(sql="COMMENT ON DATABASE " + DATABASE + " IS '" + MARKER + "';")
        yield
    finally:
        CONTAINER = None
        docker("rm", "-f", "-v", container)


def psql(*, sql=None, path=None):
    if CONTAINER is not None:
        source = path.read_text(encoding="utf-8") if path is not None else sql
        return docker("exec", "-i", CONTAINER, "psql", "-X", "-w", "-qAt",
                      "-F", "|", "-v", "ON_ERROR_STOP=1", "-h",
                      "/var/run/postgresql", "-U", "postgres", "-d", DATABASE,
                      input_text=source).splitlines()

    # Ignore libpq environment redirections and startup configuration.
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
    env["PGCONNECT_TIMEOUT"] = "5"
    args = ["psql", "-X", "-w", "-qAt", "-F", "|", "-v", "ON_ERROR_STOP=1",
            "-h", "/var/run/postgresql", "-p", "5432", "-d", DATABASE]
    if path is not None:
        args += ["-f", str(path)]
    result = subprocess.run(args, input=sql, text=True, capture_output=True,
                            env=env, timeout=30, check=True)
    return result.stdout.splitlines()


def require(actual, expected, name):
    if sorted(actual) != sorted(expected):
        raise AssertionError(f"{name}: unexpected aggregate audit rows: {actual!r}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--authorized", action="store_true")
    parser.add_argument("--docker-image", help="Already installed official postgres:17 tag")
    args = parser.parse_args()
    if not args.authorized:
        parser.error("Explicit differential test authorization required")
    if args.docker_image:
        with isolated_container(args.docker_image):
            run_fixture()
    else:
        run_fixture()


def run_fixture():
    opening = ROOT / "scripts/audit/demo-opening-journal-evidence.sql"
    accounting = ROOT / "scripts/audit/demo-accounting-readiness.sql"
    psql(sql=SETUP)
    controls = [
        "conversion_journal", "conversion_journal_exact_postings", "conversion_journal_reference",
        "conversion_quote_cardinality", "conversion_quote_match",
        "ledger_alerts", "ledger_balance", "opening_balance_evidence",
        "opening_balance_matches_default", "transfer_reconciliation",
    ]
    require(psql(path=accounting), [f"{c}|0|0|NO_EVIDENCE" for c in controls], "empty accounting")
    require(psql(path=opening), ["wallets|0|0|0|0", "opening_transactions|0|0|0|0"], "empty opening")
    if CONTAINER is not None:
        psql(sql=POSITIVE)
        positive_expected = []
        for control in controls:
            inspected = 8 if control == "conversion_journal_reference" else (2 if control.startswith("conversion_") else 1)
            positive_expected.append(f"{control}|{inspected}|0|PASS")
        require(psql(path=accounting), positive_expected, "positive accounting")
        require(psql(path=opening), ["wallets|1|0|0|1", "opening_transactions|1|0|0|0"], "positive opening")
        psql(sql=CLEAR_POSITIVE)
        require(psql(path=accounting), [f"{c}|0|0|NO_EVIDENCE" for c in controls], "reset synthetic fixture")
    psql(sql=DATA)
    require(psql(path=opening), ["wallets|4|1|2|1", "opening_transactions|5|0|1|0"], "opening classifications")
    expected = [
        "conversion_journal|9|4|REVIEW_REQUIRED",
        "conversion_journal_exact_postings|9|6|REVIEW_REQUIRED",
        "conversion_journal_reference|34|2|REVIEW_REQUIRED",
        "conversion_quote_cardinality|9|3|REVIEW_REQUIRED",
        "conversion_quote_match|9|3|REVIEW_REQUIRED",
        "ledger_balance|6|5|REVIEW_REQUIRED",
    ]
    expected += [f"{c}|0|0|NO_EVIDENCE" for c in controls if not c.startswith("conversion_") and c != "ledger_balance"]
    require(psql(path=accounting), expected, "conversion classifications")
    # A second read confirms stable aggregate results without changing fixtures.
    require(psql(path=accounting), expected, "repeat read stability")
    print("PASS: synthetic differential opening and conversion audit classifications")
    print("Fixture only; no hosted schema, balances, or application acceptance verified.")


if __name__ == "__main__":
    main()
