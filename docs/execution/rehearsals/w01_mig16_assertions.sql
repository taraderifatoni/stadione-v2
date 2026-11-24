\set ON_ERROR_STOP on
-- MIG16 fixture. Serial state-machine semantics (NOT concurrent race proof).
-- Requires self-contained baseline bootstrap + migrations 12,14,15,16 from the owned runner.
DO $$
DECLARE v_venue uuid; v_user uuid; v_slot uuid; v_booking uuid; v_shift uuid; v_pos uuid;
       a jsonb; b jsonb; done jsonb; late jsonb; r jsonb; neg jsonb; st text; n int;
       v_invoice text; v_provider_id text;
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','mig16') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'mig16@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1 RETURNING id INTO v_slot;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending') RETURNING id INTO v_booking;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status)
    VALUES (gen_random_uuid(),v_shift,v_booking,'booking',v_booking,150000,'doku','completed','pending') RETURNING id INTO v_pos;

  r := public.prepare_checkout('PAY-M16','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF r->>'ok' IS DISTINCT FROM 'true' OR nullif(r->>'request_id','') IS NULL THEN RAISE EXCEPTION 'prepare failed %',r; END IF;
  v_invoice := r->>'invoice'; v_provider_id := r->>'request_id';

  -- Isolated negative: wrong token while still claiming (not masked by provider_created state).
  a := public.claim_payment_intent('PAY-M16', 60);
  neg := public.complete_checkout_intent('PAY-M16', 'TOKEN-WRONG', v_invoice, 'https://staging/no');
  IF neg->>'reason' IS DISTINCT FROM 'stale_token' THEN RAISE EXCEPTION 'wrong token reason %',neg; END IF;
  SELECT status INTO st FROM public.payment_intents WHERE idempotency_key='PAY-M16';
  IF st <> 'claiming' THEN RAISE EXCEPTION 'wrong token mutated state'; END IF;

  -- Isolated negative: wrong invoice with the VALID current token, still claiming.
  neg := public.complete_checkout_intent('PAY-M16', a->>'claim_token', 'INV-NOT-THIS', 'https://staging/no');
  IF neg->>'reason' IS DISTINCT FROM 'ineligible_state' THEN RAISE EXCEPTION 'wrong invoice reason %',neg; END IF;
  SELECT status INTO st FROM public.payment_intents WHERE idempotency_key='PAY-M16';
  IF st <> 'claiming' THEN RAISE EXCEPTION 'wrong invoice mutated state'; END IF;

  -- A lease held; B refused.
  b := public.claim_payment_intent('PAY-M16', 60);
  IF b->>'reason' IS DISTINCT FROM 'lease_held' THEN RAISE EXCEPTION 'B not refused %',b; END IF;

  -- Expire A, B reacquires: new token/generation, stable provider id.
  UPDATE public.payment_intents SET updated_at = now() - interval '120 seconds' WHERE idempotency_key='PAY-M16';
  b := public.claim_payment_intent('PAY-M16', 60);
  IF b->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'B claim failed'; END IF;
  IF a->>'doku_request_id' IS DISTINCT FROM b->>'doku_request_id'
     OR b->>'doku_request_id' IS DISTINCT FROM v_provider_id THEN RAISE EXCEPTION 'provider id not stable'; END IF;
  IF a->>'claim_token' = b->>'claim_token' THEN RAISE EXCEPTION 'token did not rotate'; END IF;

  done := public.complete_checkout_intent('PAY-M16', b->>'claim_token', v_invoice, 'https://staging/pay-B');
  IF done->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'B completion failed %',done; END IF;
  late := public.complete_checkout_intent('PAY-M16', a->>'claim_token', v_invoice, 'https://staging/pay-A');
  IF late->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'late A accepted'; END IF;
  SELECT claim_generation, claim_token INTO n, st FROM public.payment_intents WHERE idempotency_key='PAY-M16';
  IF n IS NULL OR n < 2 OR nullif(st,'') IS NULL THEN RAISE EXCEPTION 'generation/token not persisted'; END IF;
  SELECT payment_url INTO st FROM public.payment_intents WHERE idempotency_key='PAY-M16';
  IF st <> 'https://staging/pay-B' THEN RAISE EXCEPTION 'late A overwrote URL'; END IF;

  -- Non-claiming state with correct token/invoice is rejected.
  neg := public.complete_checkout_intent('PAY-M16', b->>'claim_token', v_invoice, 'https://staging/again');
  IF neg->>'reason' IS DISTINCT FROM 'ineligible_state' THEN RAISE EXCEPTION 'state guard %',neg; END IF;

  -- ACL metadata: PUBLIC pseudo-role is grantee 0 in pg_proc.proacl; anon/authenticated must not execute.
  IF to_regprocedure('public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)') IS NULL THEN
    RAISE EXCEPTION 'exact overload missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
    WHERE p.oid = to_regprocedure('public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)')
      AND x.grantee=0 AND x.privilege_type='EXECUTE') THEN
    RAISE EXCEPTION 'PUBLIC EXECUTE still granted';
  END IF;
  IF has_function_privilege('service_role','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') IS NOT TRUE
     OR has_function_privilege('anon','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE')
     OR has_function_privilege('authenticated','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') THEN
    RAISE EXCEPTION 'function ACL wrong';
  END IF;

  -- Callback after completion: settled payment, POS settlement synced, duplicate is a no-op.
  r := public.process_doku_notification('REQ-M16', v_invoice,
    '{"transaction":{"status":"SUCCESS","total_amount":150000,"currency":"IDR"}}'::jsonb,'h16',150000,'IDR',v_venue,'booking',v_booking);
  IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'callback failed %',r; END IF;
  SELECT status INTO st FROM public.payment_records WHERE doku_invoice_id=v_invoice;
  IF st <> 'paid' THEN RAISE EXCEPTION 'payment not paid %',st; END IF;
  SELECT settlement_status INTO st FROM public.pos_transactions WHERE id=v_pos;
  IF st <> 'settled' THEN RAISE EXCEPTION 'POS settlement not synced %',st; END IF;
  r := public.process_doku_notification('REQ-M16', v_invoice, '{}'::jsonb,'h16',150000,'IDR');
  IF r->>'duplicate' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'duplicate callback not idempotent'; END IF;
  SELECT count(*) INTO n FROM public.payment_records WHERE doku_invoice_id=v_invoice;
  IF n <> 1 THEN RAISE EXCEPTION 'duplicate payment record %',n; END IF;

  -- Early callback before intent completion is a separate ordered case (serial fixture):
  -- it must be able to resolve the pre-created invoice mapping and settle exactly once.
  SELECT count(*) INTO n FROM public.invoices WHERE invoice_number=v_invoice AND pos_transaction_id=v_pos;
  IF n <> 1 THEN RAISE EXCEPTION 'invoice/POS mapping missing'; END IF;
END $$;

-- Integrated remaining proofs. SERIAL state-machine semantics only (one DO transaction);
-- true two-connection concurrency is a separate, unimplemented gate.
DO $$
DECLARE
  v_venue uuid; v_user uuid; v_slot uuid; v_booking uuid; v_shift uuid; v_pos uuid;
  prep jsonb; a jsonb; b jsonb; done_b jsonb; late_a jsonb; r jsonb;
  st text; st2 text; tok text; gen int; n int; sig_claim text := 'public.claim_payment_intent(TEXT,INT)';
  sig_complete text := 'public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)';
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','m16rem') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'m16rem@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1 RETURNING id INTO v_slot;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending') RETURNING id INTO v_booking;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status)
    VALUES (gen_random_uuid(),v_shift,v_booking,'booking',v_booking,150000,'doku','completed','pending') RETURNING id INTO v_pos;

  -- Both exact overloads must exist with correct public ACL.
  IF to_regprocedure(sig_claim) IS NULL OR to_regprocedure(sig_complete) IS NULL THEN
    RAISE EXCEPTION 'exact overload missing';
  END IF;
  FOREACH st IN ARRAY ARRAY[sig_claim, sig_complete] LOOP
    IF NOT has_function_privilege('service_role', st, 'EXECUTE') THEN RAISE EXCEPTION 'service grant missing %',st; END IF;
    IF has_function_privilege('anon', st, 'EXECUTE') OR has_function_privilege('authenticated', st, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon/authenticated granted %',st; END IF;
    IF EXISTS (SELECT 1 FROM pg_proc p
      CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
      WHERE p.oid = to_regprocedure(st) AND x.grantee=0 AND x.privilege_type='EXECUTE') THEN
      RAISE EXCEPTION 'PUBLIC EXECUTE %',st; END IF;
  END LOOP;

  -- SET ROLE: switch asserted OUTSIDE denial handlers; 42501 caught only around target calls.
  prep := public.prepare_checkout('PAY-SETROLE','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF prep->>'ok' IS DISTINCT FROM 'true' OR nullif(prep->>'request_id','') IS NULL THEN RAISE EXCEPTION 'seed setrole %',prep; END IF;
  EXECUTE 'SET LOCAL ROLE service_role';
  IF current_user IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'service switch'; END IF;
  a := public.claim_payment_intent('PAY-SETROLE',60);
  IF a->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'service claim %',a; END IF;
  r := public.complete_checkout_intent('PAY-SETROLE',a->>'claim_token',prep->>'invoice','https://staging/setrole');
  IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'service complete %',r; END IF;
  EXECUTE 'RESET ROLE';

  EXECUTE 'SET LOCAL ROLE anon';
  IF current_user IS DISTINCT FROM 'anon' THEN RAISE EXCEPTION 'anon switch'; END IF;
  BEGIN PERFORM public.claim_payment_intent('PAY-SETROLE',60); RAISE EXCEPTION 'anon claim allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  BEGIN PERFORM public.complete_checkout_intent('PAY-SETROLE','x','INV-X','https://x'); RAISE EXCEPTION 'anon complete allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  EXECUTE 'RESET ROLE';

  EXECUTE 'SET LOCAL ROLE authenticated';
  IF current_user IS DISTINCT FROM 'authenticated' THEN RAISE EXCEPTION 'authenticated switch'; END IF;
  BEGIN PERFORM public.claim_payment_intent('PAY-SETROLE',60); RAISE EXCEPTION 'authenticated claim allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  BEGIN PERFORM public.complete_checkout_intent('PAY-SETROLE','x','INV-X','https://x'); RAISE EXCEPTION 'authenticated complete allowed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  EXECUTE 'RESET ROLE';

  -- SERIAL takeover in this single transaction; expiry is injected, no pg_sleep.
  prep := public.prepare_checkout('PAY-RACE2','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF prep->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'seed race %',prep; END IF;
  a := public.claim_payment_intent('PAY-RACE2',60);
  IF a->>'ok' IS DISTINCT FROM 'true' OR nullif(a->>'claim_token','') IS NULL THEN RAISE EXCEPTION 'A claim %',a; END IF;
  b := public.claim_payment_intent('PAY-RACE2',60);
  IF b->>'reason' IS DISTINCT FROM 'lease_held' THEN RAISE EXCEPTION 'fresh B %',b; END IF;
  UPDATE public.payment_intents SET updated_at = now() - interval '120 seconds'
   WHERE idempotency_key='PAY-RACE2';
  b := public.claim_payment_intent('PAY-RACE2',60);
  IF b->>'ok' IS DISTINCT FROM 'true' OR nullif(b->>'claim_token','') IS NULL THEN RAISE EXCEPTION 'B reacquire %',b; END IF;
  IF a->>'doku_request_id' IS DISTINCT FROM b->>'doku_request_id'
     OR b->>'doku_request_id' IS DISTINCT FROM prep->>'request_id' THEN RAISE EXCEPTION 'provider id not stable'; END IF;
  IF a->>'claim_token' = b->>'claim_token' OR (b->>'claim_generation')::int IS DISTINCT FROM (a->>'claim_generation')::int + 1 THEN
    RAISE EXCEPTION 'token/generation not rotated'; END IF;
  done_b := public.complete_checkout_intent('PAY-RACE2',b->>'claim_token',prep->>'invoice','https://staging/winner-B');
  IF done_b->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'B complete %',done_b; END IF;
  late_a := public.complete_checkout_intent('PAY-RACE2',a->>'claim_token',prep->>'invoice','https://staging/late-A');
  IF late_a->>'ok' IS DISTINCT FROM 'false' OR late_a->>'reason' IS DISTINCT FROM 'stale_token' THEN
    RAISE EXCEPTION 'late A not fenced %',late_a; END IF;
  SELECT payment_url, status, claim_generation, claim_token INTO st, st2, gen, tok
    FROM public.payment_intents WHERE idempotency_key='PAY-RACE2';
  IF st IS DISTINCT FROM 'https://staging/winner-B' OR nullif(st,'') IS NULL
     OR st2 IS DISTINCT FROM 'provider_created' OR gen IS DISTINCT FROM (a->>'claim_generation')::int + 1
     OR tok IS DISTINCT FROM b->>'claim_token' THEN
    RAISE EXCEPTION 'winner state/token wrong url=% status=% gen=% token=%',st,st2,gen,tok;
  END IF;
  -- invoice-scoped uniqueness, never inferred from the shared booking fixture
  SELECT count(*) INTO n FROM public.invoices WHERE invoice_number=prep->>'invoice';
  IF n <> 1 THEN RAISE EXCEPTION 'mapping count %',n; END IF;
  SELECT count(*) INTO n FROM public.payment_records WHERE doku_invoice_id=prep->>'invoice';
  IF n <> 1 THEN RAISE EXCEPTION 'payment count %',n; END IF;

  -- Baseline seed for the transactional rollback proof (committed in autocommit).
  prep := public.prepare_checkout('PAY-RB2','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF prep->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'seed rollback %',prep; END IF;
END $$;

-- Baseline persists across the following top-level rollback in this psql session.
CREATE TEMP TABLE m16_baseline AS
SELECT p.idempotency_key, p.invoice_number, to_jsonb(p) AS intent,
       (SELECT jsonb_agg(to_jsonb(pr) ORDER BY pr.id) FROM public.payment_records pr
         WHERE pr.doku_invoice_id=p.invoice_number) AS records,
       (SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM public.invoices i
         WHERE i.invoice_number=p.invoice_number) AS mappings
FROM public.payment_intents p WHERE p.idempotency_key='PAY-RB2';

BEGIN;
DO $$
DECLARE b m16_baseline%ROWTYPE; a jsonb; r jsonb; cur public.payment_intents%ROWTYPE;
BEGIN
  IF (SELECT count(*) FROM m16_baseline) <> 1 THEN RAISE EXCEPTION 'baseline cardinality'; END IF;
  SELECT * INTO STRICT b FROM m16_baseline;
  IF nullif(b.invoice_number,'') IS NULL OR jsonb_array_length(b.records) IS DISTINCT FROM 1
     OR jsonb_array_length(b.mappings) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'baseline correlation'; END IF;
  a := public.claim_payment_intent(b.idempotency_key,60);
  IF a->>'ok' IS DISTINCT FROM 'true' OR nullif(a->>'claim_token','') IS NULL
     OR a->>'invoice' IS DISTINCT FROM b.invoice_number THEN RAISE EXCEPTION 'rollback claim %',a; END IF;
  r := public.complete_checkout_intent(b.idempotency_key,a->>'claim_token',b.invoice_number,'https://staging/rollback');
  IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'rollback complete %',r; END IF;
  SELECT * INTO STRICT cur FROM public.payment_intents WHERE idempotency_key=b.idempotency_key;
  IF cur.status IS DISTINCT FROM 'provider_created'
     OR cur.payment_url IS DISTINCT FROM 'https://staging/rollback'
     OR cur.claim_generation IS DISTINCT FROM (b.intent->>'claim_generation')::int + 1
     OR cur.claim_token IS DISTINCT FROM a->>'claim_token'
     OR cur.claim_token IS NOT DISTINCT FROM b.intent->>'claim_token' THEN
    RAISE EXCEPTION 'in-transaction mutation missing';
  END IF;
END $$;
ROLLBACK;

DO $$
DECLARE b m16_baseline%ROWTYPE; cur record;
BEGIN
  IF (SELECT count(*) FROM m16_baseline) <> 1 THEN RAISE EXCEPTION 'baseline cardinality'; END IF;
  SELECT * INTO STRICT b FROM m16_baseline;
  SELECT to_jsonb(p) AS intent,
    (SELECT jsonb_agg(to_jsonb(pr) ORDER BY pr.id) FROM public.payment_records pr
      WHERE pr.doku_invoice_id=b.invoice_number) AS records,
    (SELECT jsonb_agg(to_jsonb(i) ORDER BY i.id) FROM public.invoices i
      WHERE i.invoice_number=b.invoice_number) AS mappings
  INTO STRICT cur FROM public.payment_intents p WHERE p.idempotency_key=b.idempotency_key;
  IF cur.intent IS DISTINCT FROM b.intent OR cur.records IS DISTINCT FROM b.records
     OR cur.mappings IS DISTINCT FROM b.mappings THEN RAISE EXCEPTION 'rollback state mismatch'; END IF;
END $$;
DROP TABLE m16_baseline;
SELECT 'MIG16_ALL_SERIAL_PROOFS_OK' AS result;
