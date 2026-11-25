INSERT INTO public.court_slots(id,court_id,start_time,end_time) VALUES ('cccccccc-0000-0000-0000-000000000012','bbbbbbbb-0000-0000-0000-000000000001','22:00','23:00') ON CONFLICT (id) DO NOTHING;
-- Owned state fixture representing an accepted provider outcome whose UI confirmation was lost.
-- It is a STATE FIXTURE, not proof that a provider issued any response.
BEGIN;
INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
VALUES ('ab000000-0000-4000-8000-000000000021','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000012','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',CURRENT_DATE,'19:00','20:00',2,150000,150000,'pending')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.pos_transactions(id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000021','dddddddd-0000-0000-0000-000000000001','ab000000-0000-4000-8000-000000000021','booking','ab000000-0000-4000-8000-000000000021',150000,'doku','completed','pending','{"doku_status":"UNCONFIRMED","invoice":"INV-UNKNOWN-MOBILE"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000121','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','ab000000-0000-4000-8000-000000000021',150000,'paid','INV-UNKNOWN-MOBILE')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000221','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000021','INV-UNKNOWN-MOBILE',150000)
ON CONFLICT (id) DO NOTHING;
COMMIT;
