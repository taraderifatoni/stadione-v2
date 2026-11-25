-- Owned state fixture representing an accepted provider outcome whose UI confirmation was lost.
-- It is a STATE FIXTURE, not proof that a provider issued any response.
BEGIN;
INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
VALUES ('ab000000-0000-4000-8000-000000000020','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000003','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',CURRENT_DATE,'16:00','18:00',2,150000,150000,'pending')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.pos_transactions(id,shift_id,booking_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000020','dddddddd-0000-0000-0000-000000000001','ab000000-0000-4000-8000-000000000020','booking','ab000000-0000-4000-8000-000000000020',150000,'doku','completed','pending','{"doku_status":"UNCONFIRMED","invoice":"INV-UNKNOWN-LOST-RESPONSE"}')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000120','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','ab000000-0000-4000-8000-000000000020',150000,'paid','INV-UNKNOWN-LOST-RESPONSE')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000220','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000020','INV-UNKNOWN-LOST-RESPONSE',150000)
ON CONFLICT (id) DO NOTHING;
COMMIT;
