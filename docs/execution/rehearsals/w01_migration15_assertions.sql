\set ON_ERROR_STOP on
DO $$
DECLARE v_venue uuid; v_user uuid; v_slot uuid; v_booking uuid; v_shift uuid; v_pos uuid; r jsonb; st text; n int;
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','r4') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'r4@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1 RETURNING id INTO v_slot;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending') RETURNING id INTO v_booking;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
    VALUES (gen_random_uuid(),v_shift,v_booking,'booking',v_booking,150000,'doku','completed','pending','{}'::jsonb) RETURNING id INTO v_pos;

  -- server prepares canonical correlation before provider
  r := public.prepare_checkout('PAY-booking-'||v_booking::text,'booking',v_booking,v_pos,150000,v_venue,v_user);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'prepare failed %',r; END IF;
  -- early callback BEFORE provider response resolves invoice
  r := public.process_doku_notification('req-early',r->>'invoice','{"transaction":{"status":"SUCCESS","total_amount":150000,"currency":"IDR"}}'::jsonb,'h',150000,'IDR',v_venue,'booking',v_booking);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'early callback failed %',r; END IF;
  SELECT status INTO st FROM public.payment_records WHERE doku_invoice_id=(SELECT invoice_number FROM public.invoices WHERE pos_transaction_id=v_pos);
  IF st <> 'paid' THEN RAISE EXCEPTION 'payment not paid'; END IF;
  SELECT settlement_status INTO st FROM public.pos_transactions WHERE id=v_pos;
  IF st <> 'settled' THEN RAISE EXCEPTION 'pos settlement not synced: %',st; END IF;
  -- replay prepare returns the SAME invoice
  r := public.prepare_checkout('PAY-booking-'||v_booking::text,'booking',v_booking,v_pos,150000,v_venue,v_user);
  SELECT count(*) INTO n FROM public.payment_records WHERE reference_id=v_booking;
  IF n <> 1 THEN RAISE EXCEPTION 'duplicate payment records %',n; END IF;
  -- cross-tenant / mismatched amount rejected
  r := public.prepare_checkout('PAY-bad','booking',v_booking,v_pos,1,v_venue,v_user);
  IF (r->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'amount mismatch accepted'; END IF;
END $$;
SELECT 'MIG15_EARLY_CALLBACK_OK' AS result;
