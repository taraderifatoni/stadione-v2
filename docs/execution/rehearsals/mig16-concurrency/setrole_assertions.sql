-- ARCHIVED / SUPERSEDED — DO NOT EXECUTE. Canonical: ../w01_mig16_assertions.sql
\set ON_ERROR_STOP on
-- MIG16 privilege proof in the disposable rehearsal DB. No RLS bypass in browser.
DO $$
DECLARE v_sig text := 'public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)'; r jsonb; c jsonb;
BEGIN
  IF to_regprocedure(v_sig) IS NULL THEN RAISE EXCEPTION 'exact overload missing'; END IF;
  IF has_function_privilege('service_role', v_sig, 'EXECUTE') IS NOT TRUE THEN RAISE EXCEPTION 'service_role grant missing'; END IF;
  IF has_function_privilege('anon', v_sig, 'EXECUTE') OR has_function_privilege('authenticated', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not execute';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
    WHERE p.oid = to_regprocedure(v_sig) AND x.grantee=0 AND x.privilege_type='EXECUTE') THEN
    RAISE EXCEPTION 'PUBLIC EXECUTE granted';
  END IF;

  -- Positive: real SET ROLE service_role can claim and complete.
  EXECUTE 'SET LOCAL ROLE service_role';
  c := public.claim_payment_intent('PAY-SETROLE', 60);
  IF c->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'service claim %',c; END IF;
  r := public.complete_checkout_intent('PAY-SETROLE', c->>'claim_token', c->>'invoice', 'https://staging/setrole');
  IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'service completion %',r; END IF;
  EXECUTE 'RESET ROLE';

  -- Negative: real SET ROLE anon / authenticated must be denied.
  BEGIN
    EXECUTE 'SET LOCAL ROLE anon';
    PERFORM public.complete_checkout_intent('PAY-SETROLE', 'x', 'INV-X', 'https://x');
    RAISE EXCEPTION 'anon unexpectedly executed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  BEGIN
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM public.complete_checkout_intent('PAY-SETROLE', 'x', 'INV-X', 'https://x');
    RAISE EXCEPTION 'authenticated unexpectedly executed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
END $$;
SELECT 'MIG16_SETROLE_OK' AS result;
