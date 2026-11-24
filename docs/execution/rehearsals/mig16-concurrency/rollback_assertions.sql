-- ARCHIVED / SUPERSEDED — DO NOT EXECUTE. Canonical: ../w01_mig16_assertions.sql
\set ON_ERROR_STOP on
-- MIG16 transactional rollback proof: claim/completion state must vanish on ROLLBACK.
DO $$
DECLARE v_venue uuid; v_user uuid; v_slot uuid; v_booking uuid; v_shift uuid; v_pos uuid;
       r jsonb; st text; n int;
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','rb16') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'rb16@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1 RETURNING id INTO v_slot;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending') RETURNING id INTO v_booking;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status)
    VALUES (gen_random_uuid(),v_shift,v_booking,'booking',v_booking,150000,'doku','completed','pending') RETURNING id INTO v_pos;
  r := public.prepare_checkout('PAY-RB16','booking',v_booking,v_pos,150000,v_venue,v_user);
  IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'prepare %',r; END IF;
END $$;

BEGIN;
  SELECT public.claim_payment_intent('PAY-RB16', 60) \gset c_
  SELECT public.complete_checkout_intent('PAY-RB16', :'c_claim'::jsonb->>'claim_token',
    :'c_claim'::jsonb->>'invoice', 'https://staging/rollback') \gset d_
ROLLBACK;

DO $$
DECLARE st text; n int;
BEGIN
  SELECT status INTO st FROM public.payment_intents WHERE idempotency_key='PAY-RB16';
  IF st IS DISTINCT FROM 'intent' THEN RAISE EXCEPTION 'rollback did not restore intent state: %',st; END IF;
  SELECT count(*) INTO n FROM public.payment_records WHERE reference_id IN
    (SELECT reference_id FROM public.payment_intents WHERE idempotency_key='PAY-RB16');
  -- prepare_checkout creates the payment record OUTSIDE this transaction, so it may exist;
  -- the completion transition itself must not have leaked.
  SELECT payment_url INTO st FROM public.payment_intents WHERE idempotency_key='PAY-RB16';
  IF st IS NOT NULL THEN RAISE EXCEPTION 'rollback leaked payment_url'; END IF;
END $$;
SELECT 'MIG16_ROLLBACK_OK' AS result;
