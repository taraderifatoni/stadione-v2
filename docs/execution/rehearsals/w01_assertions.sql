\set ON_ERROR_STOP on
-- ACL: PUBLIC/anon/authenticated must NOT execute; service_role must.
DO $$
DECLARE v_sig text := 'public.process_doku_notification(TEXT,TEXT,JSONB,TEXT,NUMERIC,TEXT,UUID,TEXT,UUID)';
BEGIN
 IF has_function_privilege('public', v_sig, 'EXECUTE') THEN RAISE EXCEPTION 'PUBLIC still has EXECUTE'; END IF;
 IF has_function_privilege('anon', v_sig, 'EXECUTE') THEN RAISE EXCEPTION 'anon has EXECUTE'; END IF;
 IF has_function_privilege('authenticated', v_sig, 'EXECUTE') THEN RAISE EXCEPTION 'authenticated has EXECUTE'; END IF;
 IF NOT has_function_privilege('service_role', v_sig, 'EXECUTE') THEN RAISE EXCEPTION 'service_role missing EXECUTE'; END IF;
 IF has_function_privilege('public', 'public.finalize_doku_refund(TEXT)', 'EXECUTE') THEN RAISE EXCEPTION 'PUBLIC has finalize EXECUTE'; END IF;
END $$;
DO $$
BEGIN
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM public.process_doku_notification('x','INV-X','{}'::jsonb,'h',1,'IDR');
    RAISE EXCEPTION 'anon direct RPC allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;
END $$;
SELECT 'ACL_OK' AS result;

-- Seed reusable fixture helper.
CREATE OR REPLACE FUNCTION w01_seed(p_invoice text, p_status text, OUT venue uuid, OUT usr uuid, OUT booking uuid, OUT pay uuid, OUT pos uuid) LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','r-'||p_invoice) RETURNING id INTO venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),p_invoice||'@t') RETURNING id INTO usr;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=venue LIMIT 1;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),venue,(SELECT id FROM public.court_slots LIMIT 1),usr,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending')
    RETURNING id INTO booking;
  INSERT INTO public.payment_records (id,user_id,venue_id,reference_type,reference_id,amount,doku_invoice_id,status)
    VALUES (gen_random_uuid(),usr,venue,'booking',booking,150000,p_invoice,p_status) RETURNING id INTO pay;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),venue,usr);
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,payment_details)
    SELECT gen_random_uuid(),id,booking,'booking',booking,150000,'qris','completed','{"keep":true}'::jsonb FROM public.shifts WHERE venue_id=venue LIMIT 1 RETURNING id INTO pos;
  INSERT INTO public.invoices (id,venue_id,pos_transaction_id,invoice_number,total_amount)
    VALUES (gen_random_uuid(),venue,pos,p_invoice,150000);
END $$;

DO $$
DECLARE f record; r jsonb; st text; n int;
BEGIN
  SELECT * INTO f FROM w01_seed('INV-S1','pending');
  -- service_role positive control
  SET LOCAL ROLE service_role;
  r := public.process_doku_notification('req-s1','INV-S1','{"transaction":{"status":"SUCCESS"}}'::jsonb,'h-s1',150000,'IDR',f.venue,'booking',f.booking);
  RESET ROLE;
  IF (r->>'ok')::boolean IS NOT TRUE OR r->>'status' <> 'paid' THEN RAISE EXCEPTION 'service_role RPC failed: %',r; END IF;
  SELECT status INTO st FROM public.payment_records WHERE id=f.pay; IF st <> 'paid' THEN RAISE EXCEPTION 'not paid'; END IF;
  SELECT status INTO st FROM public.bookings WHERE id=f.booking; IF st <> 'confirmed' THEN RAISE EXCEPTION 'booking'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pos_transactions WHERE id=f.pos AND payment_details->>'keep'='true' AND payment_details->>'doku_invoice_id'='INV-S1') THEN RAISE EXCEPTION 'POS details lost'; END IF;
  IF (r->>'pos_updated')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'pos_updated false'; END IF;

  -- duplicate same hash/invoice -> duplicate
  r := public.process_doku_notification('req-s1','INV-S1','{}'::jsonb,'h-s1',150000,'IDR');
  IF (r->>'duplicate')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'duplicate missing'; END IF;
  -- duplicate request id but DIFFERENT hash/invoice -> event_conflict
  r := public.process_doku_notification('req-s1','INV-OTHER','{}'::jsonb,'h-other',150000,'IDR');
  IF r->>'reason' <> 'event_conflict' THEN RAISE EXCEPTION 'event_conflict missing: %',r; END IF;
END $$;
SELECT 'SUCCESS_DUP_CONFLICT_OK' AS result;

DO $$
DECLARE f record; r jsonb; st text;
BEGIN
  SELECT * INTO f FROM w01_seed('INV-REF','refunded');
  r := public.process_doku_notification('req-ref','INV-REF','{"transaction":{"status":"SUCCESS"}}'::jsonb,'h-ref',150000,'IDR');
  IF (r->>'ignored')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'refunded->SUCCESS not ignored: %',r; END IF;
  SELECT status INTO st FROM public.payment_records WHERE id=f.pay; IF st <> 'refunded' THEN RAISE EXCEPTION 'refunded regressed'; END IF;

  SELECT * INTO f FROM w01_seed('INV-EXP','pending');
  r := public.process_doku_notification('req-exp','INV-EXP','{"transaction":{"status":"EXPIRED"}}'::jsonb,'h-exp',150000,'IDR');
  SELECT status INTO st FROM public.payment_records WHERE id=f.pay; IF st <> 'failed' THEN RAISE EXCEPTION 'EXPIRED not mapped to baseline failed: %',st; END IF;
END $$;
SELECT 'STATE_GRAPH_OK' AS result;

-- Fault injection: fail at notification insert, AFTER payment/booking writes.
CREATE OR REPLACE FUNCTION w01_fail_notify() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected notification failure'; END $$;
CREATE TRIGGER w01_fail_notify_trg BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION w01_fail_notify();
DO $$
DECLARE f record; failed boolean := false; st text; n int;
BEGIN
  SELECT * INTO f FROM w01_seed('INV-FAULT','pending');
  BEGIN
    PERFORM public.process_doku_notification('req-fault','INV-FAULT','{"transaction":{"status":"SUCCESS"}}'::jsonb,'h-fault',150000,'IDR',f.venue,'booking',f.booking);
  EXCEPTION WHEN OTHERS THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'fault injection did not raise'; END IF;
  SELECT status INTO st FROM public.payment_records WHERE id=f.pay; IF st <> 'pending' THEN RAISE EXCEPTION 'partial payment write'; END IF;
  SELECT status INTO st FROM public.bookings WHERE id=f.booking; IF st <> 'pending' THEN RAISE EXCEPTION 'partial booking write'; END IF;
  SELECT count(*) INTO n FROM public.doku_webhook_events WHERE request_id='req-fault'; IF n <> 0 THEN RAISE EXCEPTION 'partial event marker'; END IF;
  SELECT count(*) INTO n FROM public.notifications WHERE metadata->>'doku_request_id'='req-fault'; IF n <> 0 THEN RAISE EXCEPTION 'partial notification'; END IF;
END $$;
DROP TRIGGER w01_fail_notify_trg ON public.notifications;
SELECT 'FAULT_ATOMICITY_OK' AS result;

-- Refund: persisted provider SUCCESS -> atomic finalize, duplicate, eligibility.
DO $$
DECLARE f record; r jsonb; st text; n int; akey text;
BEGIN
  SELECT * INTO f FROM w01_seed('INV-RF','paid');
  akey := 'REFUND-'||f.pos::text;
  INSERT INTO public.doku_refund_attempts (idempotency_key,pos_transaction_id,status,requested_by_user_id,original_invoice,provider_result)
    VALUES (akey,f.pos,'pending',f.usr,'INV-RF','{"status":"SUCCESS","refund_id":"RF1","original_invoice_number":"INV-RF","reason":"x"}'::jsonb);
  r := public.finalize_doku_refund(akey);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'finalize failed: %',r; END IF;
  SELECT status INTO st FROM public.pos_transactions WHERE id=f.pos; IF st <> 'refunded' THEN RAISE EXCEPTION 'pos not refunded'; END IF;
  SELECT status INTO st FROM public.payment_records WHERE id=f.pay; IF st <> 'refunded' THEN RAISE EXCEPTION 'payment not refunded'; END IF;
  SELECT status INTO st FROM public.bookings WHERE id=f.booking; IF st <> 'cancelled' THEN RAISE EXCEPTION 'booking not cancelled'; END IF;
  SELECT count(*) INTO n FROM public.refunds WHERE pos_transaction_id=f.pos; IF n <> 1 THEN RAISE EXCEPTION 'refund rows %',n; END IF;
  r := public.finalize_doku_refund(akey); IF (r->>'duplicate')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'finalize duplicate missing'; END IF;

  SELECT * INTO f FROM w01_seed('INV-RF2','failed');
  INSERT INTO public.doku_refund_attempts (idempotency_key,pos_transaction_id,status,requested_by_user_id,provider_result)
    VALUES ('REFUND-'||f.pos::text,f.pos,'pending',f.usr,'{"status":"SUCCESS","original_invoice_number":"INV-RF2"}'::jsonb);
  r := public.finalize_doku_refund('REFUND-'||f.pos::text);
  IF r->>'reason' <> 'ineligible' THEN RAISE EXCEPTION 'ineligible not rejected: %',r; END IF;
END $$;
SELECT 'REFUND_FINALIZE_OK' AS result;
