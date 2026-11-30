-- Moneda Mundial DEMO: read-only release reconciliation gate.
-- No account identifiers, credentials, or environment-specific values.
-- Run with an authorized database maintenance role, not from the mobile client.
-- An empty dataset is not proof of a successful functional test.
BEGIN TRANSACTION READ ONLY;
WITH checks AS (
  SELECT
    (SELECT count(*) FROM mwd_finance_private.demo_wallet_alerts_v1) AS wallet_checks,
    (SELECT count(*) FROM mwd_finance_private.demo_wallet_alerts_v1 WHERE alert_status IS DISTINCT FROM 'ok') AS wallet_alerts,
    (SELECT count(*) FROM mwd_finance_private.demo_ledger_alerts_v1) AS ledger_checks,
    (SELECT count(*) FROM mwd_finance_private.demo_ledger_alerts_v1 WHERE alert_status IS DISTINCT FROM 'ok') AS ledger_alerts,
    (SELECT count(*) FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM FALSE) AS unsafe_routes
)
SELECT *, CASE
  WHEN wallet_alerts > 0 OR ledger_alerts > 0 OR unsafe_routes > 0 THEN 'FAIL'
  WHEN wallet_checks = 0 OR ledger_checks = 0 THEN 'INSUFFICIENT_EVIDENCE'
  ELSE 'PASS'
END AS reconciliation_gate
FROM checks;
ROLLBACK;
-- PASS is limited to these assertions. It does not establish backup,
-- end-to-end Android readiness, or authorization of live financial activity.
