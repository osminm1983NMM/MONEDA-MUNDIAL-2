#!/usr/bin/env python3
"""Opt-in differential audit fixture. Synthetic data, local PostgreSQL 17 only.

Provision a NEW disposable local database named mwd_accounting_audit_fixture,
with database comment MWD_DISPOSABLE_ACCOUNTING_AUDIT_20261210.
Never use a hosted instance. Leaves synthetic fixture in the disposable database.
Requires psql on PATH and a local Unix socket at /var/run/postgresql.
Run only after explicit test authorization:
  python3 scripts/tests/demo-accounting-audit-differential.py --authorized
"""
import argparse
import os
from pathlib import Path
import subprocess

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


def psql(*, sql=None, path=None):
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
    if not parser.parse_args().authorized:
        parser.error("Explicit differential test authorization required")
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
