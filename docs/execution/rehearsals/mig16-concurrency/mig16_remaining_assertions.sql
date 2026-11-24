-- ARCHIVED / SUPERSEDED — DO NOT EXECUTE. Canonical: ../w01_mig16_assertions.sql
\set ON_ERROR_STOP on
-- MIG16 remaining proofs in ONE owned disposable DB. Prepared only; SQL execution pending.
-- Scenarios: seeded SET ROLE, committed lease expiry/takeover serial race, transactional rollback.
DO $$
DECLARE
  v_venue uuid; v_user uuid; v_slot uuid; v_booking uuid; v_shift uuid; v_pos uuid;
  prep jsonb; a jsonb; b jsonb; done_b jsonb; late_a jsonb; r jsonb;
  st text; gen int; n int; before_url text; before_status text; before_gen int; before_token text;
BEGIN
  -- Shared valid fixture for all scenarios.
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','m16rem') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'m16rem@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1 RETURNING id INTO v_slot;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending') RETURNING id INTO v_booking;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status)
    VALUES (gen_random_uuid(),v_shift,v_booking,'booking',v_booking,150000,'doku','completed','pending') RETURNING id INTO v_pos;

  -- (1) SET ROLE exact-overload ACL + real positive/negative execution, on a SEEDED intent.
  IF to_regprocedure('public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)') IS NULL THEN
    RAISE EXCEPTION 'exact overload missing';
  END IF;
  prep := public.prepare_checkout('PAY-SETROLE','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF prep->>'ok' IS DISTINCT FROM 'true' OR nullif(prep->>'request_id','') IS NULL THEN RAISE EXCEPTION 'seed setrole %',prep; END IF;
  IF has_function_privilege('service_role','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') IS NOT TRUE
     OR has_function_privilege('anon','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE')
     OR has_function_privilege('authenticated','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') THEN
    RAISE EXCEPTION 'function ACL wrong';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
    WHERE p.oid=to_regprocedure('public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)')
      AND x.grantee=0 AND x.privilege_type='EXECUTE') THEN RAISE EXCEPTION 'PUBLIC EXECUTE'; END IF;
  EXECUTE 'SET LOCAL ROLE service_role';
  IF current_user <> 'service_role' THEN RAISE EXCEPTION 'role switch failed'; END IF;
  a := public.claim_payment_intent('PAY-SETROLE',60);
  IF a->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'service claim %',a; END IF;
  r := public.complete_checkout_intent('PAY-SETROLE',a->>'claim_token',prep->>'invoice','https://staging/setrole');
  IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'service complete %',r; END IF;
  EXECUTE 'RESET ROLE';
  -- anon/authenticated: role switch asserted OUTSIDE the denial handler, catch only 42501 on call.
  EXECUTE 'SET LOCAL ROLE anon';
  IF current_user <> 'anon' THEN RAISE EXCEPTION 'anon switch failed'; END IF;
  BEGIN
    PERFORM public.claim_payment_intent('PAY-SETROLE',60);
    RAISE EXCEPTION 'anon claim unexpectedly allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.complete_checkout_intent('PAY-SETROLE','x','INV-X','https://x');
    RAISE EXCEPTION 'anon complete unexpectedly allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF current_user <> 'authenticated' THEN RAISE EXCEPTION 'authenticated switch failed'; END IF;
  BEGIN
    PERFORM public.claim_payment_intent('PAY-SETROLE',60);
    RAISE EXCEPTION 'authenticated claim unexpectedly allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  EXECUTE 'RESET ROLE';

  -- (2) SERIAL lease-expiry takeover with COMMITTED state, explicit aliases and assertions.
  prep := public.prepare_checkout('PAY-RACE2','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF prep->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'seed race %',prep; END IF;
  a := public.claim_payment_intent('PAY-RACE2',1);           -- A owns a 1s lease
  IF a->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'A claim %',a; END IF;
  b := public.claim_payment_intent('PAY-RACE2',60);          -- fresh lease must be refused
  IF b->>'reason' IS DISTINCT FROM 'lease_held' THEN RAISE EXCEPTION 'B fresh %',b; END IF;
  PERFORM pg_sleep(1.2);                                     -- bounded expiry wait (serial fixture)
  UPDATE public.payment_intents SET updated_at = now() - interval '120 seconds'
   WHERE idempotency_key='PAY-RACE2';                        -- deterministic expiry, not sleep alone
  b := public.claim_payment_intent('PAY-RACE2',60);          -- B reacquires committed state
  IF b->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'B reacquire %',b; END IF;
  IF a->>'doku_request_id' IS DISTINCT FROM b->>'doku_request_id' THEN RAISE EXCEPTION 'provider id changed'; END IF;
  IF a->>'claim_token' = b->>'claim_token' THEN RAISE EXCEPTION 'token not rotated'; END IF;
  done_b := public.complete_checkout_intent('PAY-RACE2',b->>'claim_token',prep->>'invoice','https://staging/winner-B');
  IF done_b->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'B complete %',done_b; END IF;
  late_a := public.complete_checkout_intent('PAY-RACE2',a->>'claim_token',prep->>'invoice','https://staging/late-A');
  IF late_a->>'ok' IS DISTINCT FROM 'false' OR late_a->>'reason' IS DISTINCT FROM 'stale_token' THEN
    RAISE EXCEPTION 'late A not fenced %',late_a; END IF;
  SELECT payment_url, status, claim_generation, claim_token INTO before_url, before_status, gen, before_token
   FROM public.payment_intents WHERE idempotency_key='PAY-RACE2';
  IF before_url <> 'https://staging/winner-B' OR before_status <> 'provider_created' THEN RAISE EXCEPTION 'winner state wrong'; END IF;
  IF gen IS NULL OR gen < 2 OR before_token IS DISTINCT FROM b->>'claim_token' THEN RAISE EXCEPTION 'generation/token wrong'; END IF;

  -- (3) Transactional rollback with full pre/post snapshot and successful in-transaction transition.
  prep := public.prepare_checkout('PAY-RB2','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF prep->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'seed rollback %',prep; END IF;
  SELECT status, payment_url, claim_generation, claim_token INTO before_status, before_url, before_gen, before_token
   FROM public.payment_intents WHERE idempotency_key='PAY-RB2';
  BEGIN
    a := public.claim_payment_intent('PAY-RB2',60);
    IF a->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'rollback claim %',a; END IF;
    r := public.complete_checkout_intent('PAY-RB2',a->>'claim_token',prep->>'invoice','https://staging/rollback');
    IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'rollback complete %',r; END IF;
    SELECT status INTO st FROM public.payment_intents WHERE idempotency_key='PAY-RB2';
    IF st <> 'provider_created' THEN RAISE EXCEPTION 'in-transaction mutation missing'; END IF;
    ROLLBACK;
  EXCEPTION WHEN OTHERS THEN
    RAISE;
  END;
  SELECT status, payment_url, claim_generation, claim_token INTO st, before_url, gen, before_token
   FROM public.payment_intents WHERE idempotency_key='PAY-RB2';
  IF st IS DISTINCT FROM before_status OR before_url IS NOT NULL OR gen IS DISTINCT FROM before_gen THEN
    RAISE EXCEPTION 'rollback state mismatch';
  END IF;
END $$;
SELECT 'MIG16_REMAINING_SERIAL_OK' AS result;
