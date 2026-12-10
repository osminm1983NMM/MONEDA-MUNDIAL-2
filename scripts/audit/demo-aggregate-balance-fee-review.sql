-- Aggregate-only DEMO audit. Read-only; never execute against production.
-- Opening agreement is with the configured default, not independent source evidence.
WITH opening AS (
 SELECT count(*) AS wallets,
 count(*) FILTER (WHERE audit_status IS DISTINCT FROM 'matches_configured_default') AS exceptions
 FROM mwd_finance_private.demo_wallet_opening_audit_v1
), reservations AS (
 SELECT count(*) FILTER (WHERE reserved_cents IS NULL OR reserved_cents < 0 OR reserved_cents > balance_cents) AS exceptions
 FROM public.mwd_wallets
), fees AS (
 SELECT count(*) AS routes,
 count(*) FILTER (WHERE real_payments_enabled IS DISTINCT FROM false) AS real_enabled_or_unknown,
 count(*) FILTER (WHERE fee_bps IS NULL OR min_fee_cents IS NULL OR provider_cost_cents IS NULL OR card_extra_cost_cents IS NULL OR least(fee_bps,min_fee_cents,provider_cost_cents,card_extra_cost_cents)<0) AS exceptions
 FROM mwd_finance_private.demo_fee_routes
), entries AS (
 SELECT t.id,count(e.id) AS n,
 count(e.id) FILTER (WHERE e.entry_side='debit') AS debit_n,
 count(e.id) FILTER (WHERE e.entry_side='credit') AS credit_n,
 sum(e.amount_minor) FILTER (WHERE e.entry_side='debit') AS debit,
 sum(e.amount_minor) FILTER (WHERE e.entry_side='credit') AS credit
 FROM mwd_finance_private.ledger_transactions t LEFT JOIN mwd_finance_private.ledger_entries e ON e.transaction_id=t.id
 WHERE t.currency_code='MWD' GROUP BY t.id
), ledger AS (
 SELECT count(*) AS transactions,count(*) FILTER (WHERE n<>2 OR debit_n<>1 OR credit_n<>1 OR debit IS NULL OR debit<=0 OR debit IS DISTINCT FROM credit) AS exceptions FROM entries
)
SELECT opening.wallets,opening.exceptions AS configured_opening_exceptions,
 reservations.exceptions AS reservation_exceptions,fees.routes,fees.real_enabled_or_unknown,
 fees.exceptions AS fee_exceptions,ledger.transactions,ledger.exceptions AS ledger_pair_exceptions
FROM opening CROSS JOIN reservations CROSS JOIN fees CROSS JOIN ledger;
-- Review empty populations, historical opening evidence, accounting policy and
-- ownership/reference coverage separately. Zero exceptions is not a release gate.
