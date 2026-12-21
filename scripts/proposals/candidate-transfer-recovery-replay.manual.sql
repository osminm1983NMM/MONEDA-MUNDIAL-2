\set ON_ERROR_STOP on
-- Manual, synthetic fixture ONLY; not a migration or a functional RPC test.
-- Checks the accounting consequences of a known recovered transfer, not its execution.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
DO $$
BEGIN
 IF current_database() <> 'mwd_candidate_contract_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'candidate-contract-20261220'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $$;
WITH opening(user_id,account_code,opening_cents,expected_reserved) AS (
 VALUES ('00000000-0000-4000-8000-000000000001'::uuid,'SYNTH-A',10000::bigint,2500::bigint),
        ('00000000-0000-4000-8000-000000000002'::uuid,'SYNTH-B',5000::bigint,0::bigint)
), expected_transfer AS (
 SELECT '00000000-0000-4000-8000-000000000101'::uuid AS id,
 '00000000-0000-4000-8000-000000000201'::uuid AS request_id,
 '00000000-0000-4000-8000-000000000001'::uuid AS sender,
 '00000000-0000-4000-8000-000000000002'::uuid AS receiver,1000::bigint AS cents
), replay AS (
 SELECT o.*, o.opening_cents
 + coalesce((SELECT sum(m.amount_cents) FROM public.mwd_operations m WHERE m.kind='transfer' AND m.destination_user_id=o.user_id),0)
 - coalesce((SELECT sum(m.amount_cents) FROM public.mwd_operations m WHERE m.kind='transfer' AND m.source_user_id=o.user_id),0) AS closing_cents
 FROM opening o
), checks AS (
 SELECT 'exact_recovered_transfer' AS control,
 count(*)=1 AND coalesce(bool_and(m.id=e.id AND m.request_id=e.request_id AND m.actor_id=e.sender
 AND m.kind='transfer' AND m.source_user_id=e.sender AND m.destination_user_id=e.receiver AND m.amount_cents=e.cents
 AND m.created_at IS NOT NULL AND m.created_at<=transaction_timestamp()),false) AS passed
 FROM public.mwd_operations m CROSS JOIN expected_transfer e
 UNION ALL
 SELECT 'per_account_replay',count(*)=2 AND coalesce(bool_and(r.user_id IS NOT NULL AND w.user_id IS NOT NULL
 AND w.account_code=r.account_code AND w.balance_cents=r.closing_cents AND w.reserved_cents=r.expected_reserved
 AND w.balance_cents-w.reserved_cents=r.closing_cents-r.expected_reserved),false)
 FROM replay r FULL JOIN public.mwd_wallets w USING(user_id)
 UNION ALL
 SELECT 'total_conservation',count(*)=2 AND coalesce(sum(balance_cents)=15000,false)
 FROM public.mwd_wallets
 UNION ALL
 SELECT 'available_and_reserved_conservation',count(*)=2
 AND coalesce(sum(reserved_cents)=2500 AND sum(balance_cents-reserved_cents)=12500,false)
 FROM public.mwd_wallets
)
SELECT count(*)=4 AND coalesce(bool_and(passed IS TRUE),false) AS replay_ok,
 jsonb_agg(jsonb_build_object('control',control,'passed',passed IS TRUE) ORDER BY control)::text AS replay_summary
 FROM checks
\gset
\echo :replay_summary
ROLLBACK;
\if :replay_ok
 \echo 'Synthetic transfer accounting replay passed. RPC, retries, RLS and concurrency remain unverified.'
\else
 DO $$ BEGIN RAISE EXCEPTION 'SYNTHETIC_TRANSFER_REPLAY_NOT_READY'; END $$;
\endif
