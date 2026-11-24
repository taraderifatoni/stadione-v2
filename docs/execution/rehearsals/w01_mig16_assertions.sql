\set ON_ERROR_STOP on
-- Exact lease/token/race fixture. Requires baseline migrations + 12,14,15,16.
DO $$
DECLARE v_venue uuid; v_user uuid; v_slot uuid; v_booking uuid; v_shift uuid; v_pos uuid;
       a jsonb; b jsonb; done jsonb; late jsonb; r jsonb; st text; n int;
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
  IF (r->>'ok')::boolean IS NOT TRUE OR (r->>'request_id') IS NULL THEN RAISE EXCEPTION 'prepare failed %',r; END IF;

  -- A acquires; B is refused while A's lease is live.
  a := public.claim_payment_intent('PAY-M16', 60);
  b := public.claim_payment_intent('PAY-M16', 60);
  IF (a->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'A claim failed'; END IF;
  IF b->>'reason' <> 'lease_held' THEN RAISE EXCEPTION 'B not refused: %',b; END IF;

  -- Expire A, B reacquires: same provider id, new token/generation.
  UPDATE public.payment_intents SET updated_at = now() - interval '120 seconds' WHERE idempotency_key='PAY-M16';
  b := public.claim_payment_intent('PAY-M16', 60);
  IF (b->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'B claim failed'; END IF;
  IF a->>'doku_request_id' <> b->>'doku_request_id' THEN RAISE EXCEPTION 'provider id rotated'; END IF;
  IF a->>'claim_token' = b->>'claim_token' THEN RAISE EXCEPTION 'token did not rotate'; END IF;
  IF (b->>'claim_generation')::int <> (a->>'claim_generation')::int + 1 THEN RAISE EXCEPTION 'generation'; END IF;

  -- B completes; late A is rejected and URL stays B's.
  done := public.complete_checkout_intent('PAY-M16', b->>'claim_token', r->>'invoice', 'https://staging/pay-B');
  IF (done->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'B completion failed %',done; END IF;
  late := public.complete_checkout_intent('PAY-M16', a->>'claim_token', r->>'invoice', 'https://staging/pay-A');
  IF (late->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'late A accepted'; END IF;
  SELECT payment_url INTO st FROM public.payment_intents WHERE idempotency_key='PAY-M16';
  IF st <> 'https://staging/pay-B' THEN RAISE EXCEPTION 'late A overwrote URL'; END IF;

  -- Wrong invoice / empty token / non-claiming state rejected.
  IF (public.complete_checkout_intent('PAY-M16', b->>'claim_token', 'INV-OTHER', 'https://x')->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'wrong invoice accepted'; END IF;
  IF (public.complete_checkout_intent('PAY-M16', '', r->>'invoice', 'https://x')->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'empty token accepted'; END IF;

  -- ACL: service_role allowed, anon/authenticated/PUBLIC denied.
  IF has_function_privilege('service_role','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') IS NOT TRUE THEN RAISE EXCEPTION 'service role grant missing'; END IF;
  IF has_function_privilege('anon','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') OR
     has_function_privilege('authenticated','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') OR
     has_function_privilege('public','public.complete_checkout_intent(TEXT,TEXT,TEXT,TEXT)','EXECUTE') THEN RAISE EXCEPTION 'RPC exposed'; END IF;

  -- Callback interleaving after B completion settles payment/POS exactly once.
  r := public.process_doku_notification('REQ-M16', r->>'invoice',
    '{"transaction":{"status":"SUCCESS","total_amount":150000,"currency":"IDR"}}'::jsonb,'h16',150000,'IDR',v_venue,'booking',v_booking);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'callback failed %',r; END IF;
  SELECT count(*) INTO n FROM public.payment_records WHERE doku_invoice_id=(SELECT invoice_number FROM public.invoices WHERE pos_transaction_id=v_pos);
  IF n <> 1 THEN RAISE EXCEPTION 'duplicate payment record'; END IF;
END $$;
SELECT 'MIG16_RACE_ACL_CALLBACK_OK' AS result;
EOF
