-- Shared, owned fixture seed. Opens a transaction; every proof ROLLBACKs at the end.
-- Deliberately no production IDs, no live provider, no real money.
BEGIN;

INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
VALUES ('00000000-0000-0000-0000-000000000401','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000003','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',DATE '2026-11-27','10:00','12:00',2,150000,150000,'pending'),
       ('00000000-0000-0000-0000-000000000402','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',DATE '2026-11-28','10:00','12:00',2,150000,150000,'pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('00000000-0000-0000-0000-000000000501','dddddddd-0000-0000-0000-000000000001','booking','00000000-0000-0000-0000-000000000401',150000,'doku','completed','pending','{"keep_me":"yes","doku_status":"PENDING"}'),
       ('00000000-0000-0000-0000-000000000502','dddddddd-0000-0000-0000-000000000001','booking','00000000-0000-0000-0000-000000000402',150000,'doku','completed','pending','{"unrelated":"row","doku_status":"PENDING"}')
ON CONFLICT (id) DO NOTHING;

UPDATE public.pos_transactions
   SET payment_details='{"keep_me":"yes","doku_status":"PENDING"}'::jsonb
 WHERE id='00000000-0000-0000-0000-000000000501';

INSERT INTO public.payment_records(id,user_id,venue_id,reference_id,reference_type,amount,status,doku_invoice_id)
VALUES ('00000000-0000-0000-0000-000000000601','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000401','booking',150000,'paid','INV-CON')
ON CONFLICT (id) DO NOTHING;
