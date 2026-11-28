-- Synthetic profile privacy and limited update permissions. Disposable DB only.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $gate$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 actor uuid; other_id uuid; original_name text; foreign_name text; affected integer; tested integer:=0;
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR
 (SELECT count(*) FROM auth.users WHERE ((id=a AND email='fixture-a@example.invalid') OR (id=b AND email='fixture-b@example.invalid')) AND coalesce(encrypted_password,'')='')<>2 OR
 (SELECT count(*) FROM public.mwd_profiles)<>2 OR
 (SELECT count(*) FROM public.mwd_profiles WHERE user_id IN (a,b))<>2
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false) THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.mwd_profiles'::regclass)
 OR has_any_column_privilege('anon','public.mwd_profiles','SELECT,INSERT,UPDATE,REFERENCES')
 OR has_table_privilege('anon','public.mwd_profiles','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_table_privilege('authenticated','public.mwd_profiles','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.mwd_profiles'::regclass AND attnum>0 AND NOT attisdropped
 AND (has_column_privilege('authenticated','public.mwd_profiles',attname,'UPDATE') IS DISTINCT FROM (attname='display_name')
 OR has_column_privilege('authenticated','public.mwd_profiles',attname,'INSERT,REFERENCES')))
 THEN RAISE EXCEPTION 'Unexpected profile permissions'; END IF;
 FOREACH actor IN ARRAY ARRAY[a,b] LOOP
  other_id:=CASE WHEN actor=a THEN b ELSE a END;
  SELECT display_name INTO STRICT original_name FROM public.mwd_profiles WHERE user_id=actor;
  SELECT display_name INTO STRICT foreign_name FROM public.mwd_profiles WHERE user_id=other_id;
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  IF (SELECT count(*) FROM public.mwd_profiles)<>1 OR NOT EXISTS(SELECT 1 FROM public.mwd_profiles WHERE user_id=actor AND display_name=original_name)
  THEN RAISE EXCEPTION 'Profile read isolation failure'; END IF;
  UPDATE public.mwd_profiles SET display_name='Synthetic privacy probe' WHERE user_id=other_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'Foreign profile update accepted'; END IF;
  UPDATE public.mwd_profiles SET display_name='Synthetic profile update' WHERE user_id=actor;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 OR NOT EXISTS(SELECT 1 FROM public.mwd_profiles WHERE user_id=actor AND display_name='Synthetic profile update')
  THEN RAISE EXCEPTION 'Own display name update failed'; END IF;
  BEGIN
   UPDATE public.mwd_profiles SET user_id=actor WHERE user_id=actor;
   RAISE EXCEPTION 'Identity column update accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
   UPDATE public.mwd_profiles SET created_at=now() WHERE user_id=actor;
   RAISE EXCEPTION 'Creation timestamp update accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.mwd_profiles SET display_name=original_name WHERE user_id=actor;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION 'Own profile restore failed'; END IF;
  RESET ROLE;
  IF (SELECT display_name FROM public.mwd_profiles WHERE user_id=other_id) IS DISTINCT FROM foreign_name
  OR (SELECT display_name FROM public.mwd_profiles WHERE user_id=actor) IS DISTINCT FROM original_name
  THEN RAISE EXCEPTION 'Profile state mismatch'; END IF;
  tested:=tested+1;
 END LOOP;
 IF tested<>2 THEN RAISE EXCEPTION 'Incomplete profile coverage'; END IF;
 RAISE NOTICE 'PASS profile isolation: two identities, own display name update, foreign updates and immutable columns denied';
END $gate$;
ROLLBACK;
