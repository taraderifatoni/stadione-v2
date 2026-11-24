\set ON_ERROR_STOP on
DO $$
DECLARE v_venue uuid; v_user uuid; v_slot uuid; v_b1 uuid; v_b2 uuid; v_shift uuid; v_p1 uuid; v_p2 uuid; r jsonb; n int;
BEGIN
  INSERT INTO public.venues (id,name,slug) VALUES (gen_random_uuid(),'R','r5') RETURNING id INTO v_venue;
  INSERT INTO auth.users (id,email) VALUES (gen_random_uuid(),'r5@t') RETURNING id INTO v_user;
  INSERT INTO public.courts (id,venue_id,name,court_type) VALUES (gen_random_uuid(),v_venue,'C','futsal');
  INSERT INTO public.court_slots (id,court_id) SELECT gen_random_uuid(),id FROM public.courts WHERE venue_id=v_venue LIMIT 1 RETURNING id INTO v_slot;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'10:00','11:00',1,150000,150000,'pending') RETURNING id INTO v_b1;
  INSERT INTO public.bookings (id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
    VALUES (gen_random_uuid(),v_venue,v_slot,v_user,CURRENT_DATE,'12:00','13:00',1,150000,150000,'pending') RETURNING id INTO v_b2;
  INSERT INTO public.shifts (id,venue_id,staff_id) VALUES (gen_random_uuid(),v_venue,v_user) RETURNING id INTO v_shift;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status)
    VALUES (gen_random_uuid(),v_shift,v_b1,'booking',v_b1,150000,'doku','completed','pending') RETURNING id INTO v_p1;
  INSERT INTO public.pos_transactions (id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status)
    VALUES (gen_random_uuid(),v_shift,v_b2,'booking',v_b2,150000,'doku','completed','pending') RETURNING id INTO v_p2;

  -- same venue + same price but POS belongs to a DIFFERENT booking => reject
  r := public.prepare_checkout('K-1','booking',v_b1,v_p2,150000,v_venue,v_user);
  IF (r->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'wrong-booking POS accepted: %',r; END IF;
  -- valid prepare
  r := public.prepare_checkout('K-2','booking',v_b1,v_p1,150000,v_venue,v_user);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'valid prepare failed %',r; END IF;
  -- replay with a DIFFERENT POS id => reject
  r := public.prepare_checkout('K-2','booking',v_b1,v_p2,150000,v_venue,v_user);
  IF (r->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'different-POS replay accepted: %',r; END IF;
  -- replay with changed amount => reject
  r := public.prepare_checkout('K-2','booking',v_b1,v_p1,1,v_venue,v_user);
  IF (r->>'ok')::boolean IS TRUE THEN RAISE EXCEPTION 'changed-amount replay accepted: %',r; END IF;
  -- valid replay keeps ONE mapping and same invoice
  r := public.prepare_checkout('K-2','booking',v_b1,v_p1,150000,v_venue,v_user);
  SELECT count(*) INTO n FROM public.invoices WHERE pos_transaction_id=v_p1;
  IF n <> 1 THEN RAISE EXCEPTION 'duplicate invoice mapping %',n; END IF;
  SELECT count(*) INTO n FROM public.payment_records WHERE reference_id=v_b1;
  IF n <> 1 THEN RAISE EXCEPTION 'duplicate payment record %',n; END IF;
END $$;
SELECT 'MIG15_NEGATIVES_OK' AS result;
