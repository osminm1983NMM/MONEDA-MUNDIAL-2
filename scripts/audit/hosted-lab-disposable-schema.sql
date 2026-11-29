-- Disposable local PostgreSQL fixture captured from LAB catalog; not a migration.
-- No user records, credentials or RLS/auth simulation. Core concurrency only.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN IF current_database() NOT LIKE 'mwd_disposable_%' THEN RAISE EXCEPTION 'disposable database required'; END IF; END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE SCHEMA mwd_financial_hosted;
CREATE TABLE mwd_financial_hosted.environment_guard (singleton boolean DEFAULT true NOT NULL, environment text DEFAULT 'sandbox'::text NOT NULL, live_funds_enabled boolean DEFAULT false NOT NULL, provider_dispatch_enabled boolean DEFAULT false NOT NULL);
CREATE TABLE mwd_financial_hosted.multi_orders (id text NOT NULL, principal bigint NOT NULL, fee bigint NOT NULL, payout bigint NOT NULL, state text DEFAULT 'awaiting_funding'::text NOT NULL);
CREATE TABLE mwd_financial_hosted.multi_events (id text NOT NULL, order_id text NOT NULL, kind text NOT NULL, usd bigint, hnl bigint, cost bigint);
CREATE TABLE mwd_financial_hosted.multi_journal (event_id text NOT NULL, order_id text NOT NULL, currency text NOT NULL, cash bigint NOT NULL, payable bigint NOT NULL, bridge bigint NOT NULL, revenue bigint NOT NULL, expense bigint NOT NULL);
CREATE TABLE mwd_financial_hosted.status_bindings (user_id uuid NOT NULL, active boolean DEFAULT false NOT NULL, created_at timestamp with time zone DEFAULT statement_timestamp() NOT NULL);
CREATE TABLE mwd_financial_hosted.order_status_projection (order_id uuid NOT NULL, user_id uuid NOT NULL, status text NOT NULL, principal_minor bigint NOT NULL, fee_minor bigint NOT NULL, total_minor bigint NOT NULL, source_currency text DEFAULT 'USD'::text NOT NULL, payout_minor bigint NOT NULL, payout_currency text DEFAULT 'HNL'::text NOT NULL, accepted_at timestamp(3) with time zone NOT NULL, ledger_id text GENERATED ALWAYS AS ((order_id)::text) STORED);
ALTER TABLE mwd_financial_hosted.environment_guard ADD CONSTRAINT environment_guard_environment_check CHECK ((environment = 'sandbox'::text));
ALTER TABLE mwd_financial_hosted.environment_guard ADD CONSTRAINT environment_guard_live_funds_enabled_check CHECK ((NOT live_funds_enabled));
ALTER TABLE mwd_financial_hosted.environment_guard ADD CONSTRAINT environment_guard_pkey PRIMARY KEY (singleton);
ALTER TABLE mwd_financial_hosted.environment_guard ADD CONSTRAINT environment_guard_provider_dispatch_enabled_check CHECK ((NOT provider_dispatch_enabled));
ALTER TABLE mwd_financial_hosted.environment_guard ADD CONSTRAINT environment_guard_singleton_check CHECK (singleton);
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_check CHECK (((principal + fee) <= '9007199254740991'::bigint));
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_fee_check CHECK (((fee >= 0) AND (fee <= '9007199254740991'::bigint)));
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_id_check CHECK ((id ~ '^[A-Za-z0-9_-]{1,100}$'::text));
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_payout_check CHECK (((payout >= 1) AND (payout <= '9007199254740991'::bigint)));
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_pkey PRIMARY KEY (id);
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_principal_check CHECK (((principal >= 1) AND (principal <= '9007199254740991'::bigint)));
ALTER TABLE mwd_financial_hosted.multi_orders ADD CONSTRAINT multi_orders_state_check CHECK ((state = ANY (ARRAY['awaiting_funding'::text, 'funding_failed'::text, 'funded'::text, 'fx_acquired'::text, 'paid'::text, 'payout_failed_converted'::text, 'payout_failed_unconverted'::text, 'refunded'::text])));
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_check CHECK (
CASE kind
    WHEN 'funding_confirmed'::text THEN ((usd IS NOT NULL) AND (hnl IS NULL) AND (cost IS NULL))
    WHEN 'funding_failed'::text THEN ((usd IS NULL) AND (hnl IS NULL) AND (cost IS NULL))
    WHEN 'fx_acquired'::text THEN ((usd IS NOT NULL) AND (hnl IS NOT NULL) AND (cost IS NOT NULL))
    WHEN 'payout_confirmed'::text THEN ((usd IS NULL) AND (hnl IS NOT NULL) AND (cost IS NULL))
    WHEN 'payout_failed'::text THEN ((usd IS NULL) AND (hnl IS NULL) AND (cost IS NULL))
    WHEN 'fx_unwound'::text THEN ((usd IS NOT NULL) AND (hnl IS NOT NULL) AND (cost IS NOT NULL))
    WHEN 'refund_confirmed'::text THEN ((usd IS NOT NULL) AND (hnl IS NULL) AND (cost IS NULL))
    ELSE false
END);
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_cost_check CHECK (((cost IS NULL) OR ((cost >= 0) AND (cost <= '9007199254740991'::bigint))));
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_hnl_check CHECK (((hnl IS NULL) OR ((hnl >= 1) AND (hnl <= '9007199254740991'::bigint))));
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_id_check CHECK ((id ~ '^[A-Za-z0-9_-]{1,100}$'::text));
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_id_order_id_key UNIQUE (id, order_id);
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES mwd_financial_hosted.multi_orders(id);
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_pkey PRIMARY KEY (id);
ALTER TABLE mwd_financial_hosted.multi_events ADD CONSTRAINT multi_events_usd_check CHECK (((usd IS NULL) OR ((usd >= 1) AND (usd <= '9007199254740991'::bigint))));
ALTER TABLE mwd_financial_hosted.multi_journal ADD CONSTRAINT multi_journal_check CHECK (((((((cash)::numeric + (payable)::numeric) + (bridge)::numeric) + (revenue)::numeric) + (expense)::numeric) = (0)::numeric));
ALTER TABLE mwd_financial_hosted.multi_journal ADD CONSTRAINT multi_journal_check1 CHECK (((cash <> 0) OR (payable <> 0) OR (bridge <> 0) OR (revenue <> 0) OR (expense <> 0)));
ALTER TABLE mwd_financial_hosted.multi_journal ADD CONSTRAINT multi_journal_check2 CHECK (((currency = 'USD'::text) OR ((payable = 0) AND (revenue = 0) AND (expense = 0))));
ALTER TABLE mwd_financial_hosted.multi_journal ADD CONSTRAINT multi_journal_currency_check CHECK ((currency = ANY (ARRAY['USD'::text, 'HNL'::text])));
ALTER TABLE mwd_financial_hosted.multi_journal ADD CONSTRAINT multi_journal_event_id_order_id_fkey FOREIGN KEY (event_id, order_id) REFERENCES mwd_financial_hosted.multi_events(id, order_id);
ALTER TABLE mwd_financial_hosted.multi_journal ADD CONSTRAINT multi_journal_pkey PRIMARY KEY (event_id, currency);
ALTER TABLE mwd_financial_hosted.status_bindings ADD CONSTRAINT status_bindings_pkey PRIMARY KEY (user_id);
ALTER TABLE mwd_financial_hosted.status_bindings ADD CONSTRAINT status_bindings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT hosted_projection_ledger_fk FOREIGN KEY (ledger_id) REFERENCES mwd_financial_hosted.multi_orders(id) ON DELETE RESTRICT;
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_accepted_at_check CHECK (isfinite(accepted_at));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_check CHECK (((total_minor)::numeric = ((principal_minor)::numeric + (fee_minor)::numeric)));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_fee_minor_check CHECK ((fee_minor >= 0));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_payout_currency_check CHECK ((payout_currency = 'HNL'::text));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_payout_minor_check CHECK ((payout_minor > 0));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_pkey PRIMARY KEY (order_id);
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_principal_minor_check CHECK ((principal_minor > 0));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_source_currency_check CHECK ((source_currency = 'USD'::text));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_status_check CHECK ((status = ANY (ARRAY['funding_pending'::text, 'funding_failed'::text, 'funded'::text, 'payout_pending'::text, 'payout_failed'::text, 'paid'::text, 'refund_pending'::text, 'refunded'::text])));
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_user_id_fkey FOREIGN KEY (user_id) REFERENCES mwd_financial_hosted.status_bindings(user_id) ON DELETE RESTRICT;
ALTER TABLE mwd_financial_hosted.order_status_projection ADD CONSTRAINT order_status_projection_user_id_order_id_key UNIQUE (user_id, order_id);
CREATE OR REPLACE FUNCTION mwd_financial_hosted.deny_journal_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$ BEGIN RAISE EXCEPTION 'APPEND_ONLY'; END $function$
;
CREATE OR REPLACE FUNCTION mwd_financial_hosted.hosted_project_state(p_state text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT CASE p_state WHEN 'awaiting_funding' THEN 'funding_pending' WHEN 'funding_failed' THEN 'funding_failed'
 WHEN 'funded' THEN 'funded' WHEN 'fx_acquired' THEN 'funded' WHEN 'paid' THEN 'paid'
 WHEN 'payout_failed_converted' THEN 'payout_failed' WHEN 'payout_failed_unconverted' THEN 'payout_failed'
 WHEN 'refunded' THEN 'refunded' END
$function$
;
CREATE OR REPLACE FUNCTION mwd_financial_hosted.hosted_projection_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'mwd_financial_hosted', 'pg_temp'
AS $function$
DECLARE o multi_orders%ROWTYPE;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.order_id,NEW.user_id,NEW.principal_minor,NEW.fee_minor,NEW.total_minor,NEW.payout_minor,NEW.accepted_at)
 IS DISTINCT FROM (OLD.order_id,OLD.user_id,OLD.principal_minor,OLD.fee_minor,OLD.total_minor,OLD.payout_minor,OLD.accepted_at)
 THEN RAISE EXCEPTION 'PROJECTION_IDENTITY_IMMUTABLE'; END IF;
 SELECT * INTO STRICT o FROM multi_orders WHERE id=NEW.order_id::text FOR UPDATE;
 IF (NEW.status,NEW.principal_minor,NEW.fee_minor,NEW.total_minor,NEW.payout_minor)
 IS DISTINCT FROM (hosted_project_state(o.state),o.principal,o.fee,o.principal+o.fee,o.payout)
 THEN RAISE EXCEPTION 'PROJECTION_LEDGER_MISMATCH'; END IF;
 RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION mwd_financial_hosted.hosted_sync_projection()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'mwd_financial_hosted', 'pg_temp'
AS $function$
BEGIN
 IF (NEW.id,NEW.principal,NEW.fee,NEW.payout) IS DISTINCT FROM (OLD.id,OLD.principal,OLD.fee,OLD.payout)
 THEN RAISE EXCEPTION 'LEDGER_ORDER_IMMUTABLE'; END IF;
 IF NEW.state IS DISTINCT FROM OLD.state THEN
 UPDATE order_status_projection SET status=hosted_project_state(NEW.state) WHERE ledger_id=NEW.id;
 END IF;
 RETURN NEW;
END $function$
;
CREATE OR REPLACE FUNCTION mwd_financial_hosted.multi_apply(p_id text, p_event text, p_kind text, p_usd bigint, p_hnl bigint, p_cost bigint)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'mwd_financial_hosted', 'pg_temp'
AS $function$
DECLARE o multi_orders%ROWTYPE; prior multi_events%ROWTYPE; total bigint; next_state text;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'MULTI_ISOLATION_REQUIRED'; END IF;
 IF p_event IS NULL OR p_event !~ '^[A-Za-z0-9_-]{1,100}$' THEN RAISE EXCEPTION 'INVALID_EVENT'; END IF;
 -- Stable global event lock before per-order lock. Cross-order ID reuse cannot race.
 PERFORM pg_advisory_xact_lock(hashtextextended('mwd-multi-event:'||p_event,0));
 SELECT * INTO prior FROM multi_events WHERE id=p_event;
 IF FOUND THEN
  IF (prior.order_id,prior.kind,prior.usd,prior.hnl,prior.cost) IS DISTINCT FROM (p_id,p_kind,p_usd,p_hnl,p_cost) THEN RAISE EXCEPTION 'EVENT_ID_CONFLICT'; END IF;
  RETURN 'duplicate';
 END IF;
 SELECT * INTO STRICT o FROM multi_orders WHERE id=p_id FOR UPDATE;
 total:=o.principal+o.fee;
 -- Shape/amount range checked before any posting; exceptions roll back event and state.
 INSERT INTO multi_events VALUES(p_event,p_id,p_kind,p_usd,p_hnl,p_cost);
 CASE p_kind
 WHEN 'funding_confirmed' THEN
  IF o.state<>'awaiting_funding' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF p_usd<>total THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  INSERT INTO multi_journal VALUES(p_event,p_id,'USD',total,-total,0,0,0); next_state:='funded';
 WHEN 'funding_failed' THEN
  IF o.state<>'awaiting_funding' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  next_state:='funding_failed';
 WHEN 'fx_acquired' THEN
  IF o.state<>'funded' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF p_usd<>o.principal OR p_hnl<>o.payout THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  INSERT INTO multi_journal VALUES(p_event,p_id,'USD',-o.principal-p_cost,0,o.principal,0,p_cost),
   (p_event,p_id,'HNL',o.payout,0,-o.payout,0,0); next_state:='fx_acquired';
 WHEN 'payout_confirmed' THEN
  IF o.state<>'fx_acquired' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF p_hnl<>o.payout THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  INSERT INTO multi_journal VALUES(p_event,p_id,'HNL',-o.payout,0,o.payout,0,0),
   (p_event,p_id,'USD',0,total,-o.principal,-o.fee,0); next_state:='paid';
 WHEN 'payout_failed' THEN
  IF o.state NOT IN ('funded','fx_acquired') THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  next_state:=CASE WHEN o.state='funded' THEN 'payout_failed_unconverted' ELSE 'payout_failed_converted' END;
 WHEN 'fx_unwound' THEN
  IF o.state<>'payout_failed_converted' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF p_usd<>o.principal OR p_hnl<>o.payout THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  INSERT INTO multi_journal VALUES(p_event,p_id,'HNL',-o.payout,0,o.payout,0,0),
   (p_event,p_id,'USD',o.principal-p_cost,0,-o.principal,0,p_cost); next_state:='payout_failed_unconverted';
 WHEN 'refund_confirmed' THEN
  IF o.state<>'payout_failed_unconverted' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF p_usd<>total THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  INSERT INTO multi_journal VALUES(p_event,p_id,'USD',-total,total,0,0,0); next_state:='refunded';
 ELSE RAISE EXCEPTION 'INVALID_EVENT';
 END CASE;
 UPDATE multi_orders SET state=next_state WHERE id=p_id;
 RETURN next_state;
END $function$
;
CREATE OR REPLACE FUNCTION mwd_financial_hosted.multi_create(p_id text, p_principal bigint, p_fee bigint, p_payout bigint)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'mwd_financial_hosted', 'pg_temp'
AS $function$
DECLARE o multi_orders%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'MULTI_ISOLATION_REQUIRED'; END IF;
 INSERT INTO multi_orders(id,principal,fee,payout) VALUES(p_id,p_principal,p_fee,p_payout)
 ON CONFLICT(id) DO NOTHING RETURNING * INTO o;
 IF FOUND THEN RETURN 'created'; END IF;
 SELECT * INTO STRICT o FROM multi_orders WHERE id=p_id;
 IF (o.principal,o.fee,o.payout) IS DISTINCT FROM (p_principal,p_fee,p_payout) THEN RAISE EXCEPTION 'ORDER_ID_CONFLICT'; END IF;
 RETURN 'duplicate';
END $function$
;
CREATE TRIGGER hosted_projection_check BEFORE INSERT OR UPDATE ON mwd_financial_hosted.order_status_projection FOR EACH ROW EXECUTE FUNCTION mwd_financial_hosted.hosted_projection_check();
CREATE TRIGGER hosted_sync_projection AFTER UPDATE ON mwd_financial_hosted.multi_orders FOR EACH ROW EXECUTE FUNCTION mwd_financial_hosted.hosted_sync_projection();
CREATE TRIGGER multi_events_append_only BEFORE DELETE OR UPDATE ON mwd_financial_hosted.multi_events FOR EACH ROW EXECUTE FUNCTION mwd_financial_hosted.deny_journal_mutation();
CREATE TRIGGER multi_journal_append_only BEFORE DELETE OR UPDATE ON mwd_financial_hosted.multi_journal FOR EACH ROW EXECUTE FUNCTION mwd_financial_hosted.deny_journal_mutation();
INSERT INTO mwd_financial_hosted.environment_guard(singleton,environment,live_funds_enabled,provider_dispatch_enabled) VALUES(true,'sandbox',false,false);
COMMIT;
