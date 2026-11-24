\set ON_ERROR_STOP on
DO $$
DECLARE v_venue uuid; v_user uuid; v_booking uuid; v_pay uuid; v_shift uuid; v_pos uuid; r jsonb; st text;
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','r3') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'r3@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,(SELECT id FROM public.court_slots LIMIT 1),v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'paid') RETURNING id INTO v_booking;
  INSERT INTO public.payment_records (id,user_id,venue_id,reference_type,reference_id,amount,doku_invoice_id,status)
    VALUES (gen_random_uuid(),v_user,v_venue,'booking',v_booking,150000,'INV-R3','paid') RETURNING id INTO v_pay;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,payment_details)
    VALUES (gen_random_uuid(),v_shift,v_booking,'booking',v_booking,150000,'qris','completed','{}'::jsonb) RETURNING id INTO v_pos;
  INSERT INTO public.invoices (id,venue_id,pos_transaction_id,invoice_number,total_amount)
    VALUES (gen_random_uuid(),v_venue,v_pos,'INV-R3',150000);
  INSERT INTO public.doku_refund_attempts (idempotency_key,pos_transaction_id,status,requested_by_user_id,original_invoice,provider_result)
    VALUES ('REFUND-'||v_pos::text,v_pos,'pending',v_user,'INV-R3','{"status":"SUCCESS","refund_id":"RF3","original_invoice_number":"INV-R3","reason":"x"}'::jsonb);
  r := public.finalize_doku_refund('REFUND-'||v_pos::text);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'finalize failed: %',r; END IF;
  SELECT status INTO st FROM public.pos_transactions WHERE id=v_pos; IF st<>'refunded' THEN RAISE EXCEPTION 'pos'; END IF;
  SELECT settlement_status INTO st FROM public.pos_transactions WHERE id=v_pos; IF st<>'refunded' THEN RAISE EXCEPTION 'settlement'; END IF;
  SELECT status INTO st FROM public.payment_records WHERE id=v_pay; IF st<>'refunded' THEN RAISE EXCEPTION 'payment'; END IF;

  -- offline strict: missing SUCCESS must be ineligible, settled required
  INSERT INTO public.doku_refund_attempts (idempotency_key,pos_transaction_id,status,requested_by_user_id,provider_result)
    VALUES ('OFF-'||v_pos::text,v_pos,'pending',v_user,'{}'::jsonb);
  r := public.finalize_offline_refund('OFF-'||v_pos::text);
  IF r->>'reason' <> 'ineligible' THEN RAISE EXCEPTION 'offline success guard missing: %',r; END IF;
END $$;
SELECT 'MIG14_RPC_OK' AS result;
