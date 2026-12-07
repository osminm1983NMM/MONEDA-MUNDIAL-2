-- Synthetic prerequisite schema for pickup expiry rehearsal.
-- Run only on a freshly created, dedicated PostgreSQL 17 disposable cluster.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
 IF current_database()<>'mwd_pickup_expiry_fixture'
 OR current_setting('server_version_num')::int / 10000 <> 17
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_PICKUP_EXPIRY_20261130'
 THEN RAISE EXCEPTION 'DISPOSABLE_PICKUP_EXPIRY_FIXTURE_REQUIRED'; END IF;
END $guard$;
BEGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA mwd_remittance_demo_private;
CREATE FUNCTION mwd_remittance_demo_private.assert_owner() RETURNS uuid
 LANGUAGE plpgsql STABLE SET search_path='' AS $f$
 BEGIN
  IF current_setting('fixture.owner',true) IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION 'Fixture owner required' USING ERRCODE='42501'; END IF;
  RETURN '00000000-0000-0000-0000-000000000001'::uuid;
 END;
$f$;
CREATE TABLE mwd_remittance_demo_private.orders(
 id uuid PRIMARY KEY,
 status text NOT NULL CHECK(status IN ('simulated','cancelled'))
);
CREATE TABLE mwd_remittance_demo_private.payout_assignments(
 id uuid PRIMARY KEY,
 order_id uuid UNIQUE NOT NULL REFERENCES mwd_remittance_demo_private.orders(id),
 status text NOT NULL CHECK(status IN ('planned','cancelled'))
);
CREATE TABLE mwd_remittance_demo_private.pickup_code_samples(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 assignment_id uuid UNIQUE NOT NULL REFERENCES mwd_remittance_demo_private.payout_assignments(id),
 token_sha256 text UNIQUE NOT NULL CHECK(token_sha256 ~ '^[a-f0-9]{64}$'),
 issue_request_id uuid NOT NULL,
 created_by uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','expired','cancelled','locked','consumed')),
 failed_attempts integer NOT NULL DEFAULT 0 CHECK(failed_attempts BETWEEN 0 AND 5),
 identity_check_simulated_at timestamptz,
 identity_check_request_id uuid,
 consume_request_id uuid,
 closed_at timestamptz,
 CHECK((status='active')=(closed_at IS NULL)),
 CHECK((identity_check_simulated_at IS NULL)=(identity_check_request_id IS NULL)),
 CHECK((status='consumed')=(consume_request_id IS NOT NULL))
);
CREATE TABLE mwd_remittance_demo_private.pickup_code_events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sample_id uuid NOT NULL REFERENCES mwd_remittance_demo_private.pickup_code_samples(id),
 actor_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('issued','expired','cancelled','mock_identity_checked','wrong_code','locked','consumed'))
);
CREATE TABLE mwd_remittance_demo_private.pickup_code_attempts(
 sample_id uuid NOT NULL REFERENCES mwd_remittance_demo_private.pickup_code_samples(id),
 request_id uuid NOT NULL,
 result jsonb NOT NULL,
 request_fingerprint text CHECK(request_fingerprint ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(sample_id,request_id)
);
REVOKE ALL ON SCHEMA mwd_remittance_demo_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA mwd_remittance_demo_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION mwd_remittance_demo_private.assert_owner() FROM PUBLIC,anon,authenticated;
COMMIT;
