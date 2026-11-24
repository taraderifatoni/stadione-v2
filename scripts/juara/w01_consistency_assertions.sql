-- Executable consistency assertions. Run with ON_ERROR_STOP=1; any wrong result aborts.
\set VERBOSITY verbose
BEGIN;
-- Temporarily allow duplicate invoice numbers inside this rolled-back transaction.
ALTER TABLE public.invoices DROP CONSTRAINT invoices_invoice_number_key;

INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
VALUES ('00000000-0000-0000-0000-000000000401','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000003','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',DATE '2026-11-27','10:00','12:00',2,150000,150000,'pending') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('00000000-0000-0000-0000-000000000501','dddddddd-0000-0000-0000-000000000001','booking','00000000-0000-0000-0000-000000000401',150000,'doku','completed','pending','{"keep_me":"yes"}'),
       ('00000000-0000-0000-0000-000000000502','dddddddd-0000-0000-0000-000000000001','booking','00000000-0000-0000-0000-000000000402',150000,'doku','completed','pending','{"unrelated":"row"}') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_id,reference_type,amount,status,doku_invoice_id)
VALUES ('00000000-0000-0000-0000-000000000601','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000401','booking',150000,'paid','INV-CON') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('00000000-0000-0000-0000-000000000701','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000501','INV-CON',150000) ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF r->>'ok' <> 'true' OR r->>'tender_id' <> '00000000-0000-0000-0000-000000000501' THEN
    RAISE EXCEPTION 'canonical mapping failed: %', r; END IF;
  IF (SELECT payment_details->>'keep_me' FROM public.pos_transactions WHERE id='00000000-0000-0000-0000-000000000501') <> 'yes'
     OR (SELECT payment_details->>'doku_status' FROM public.pos_transactions WHERE id='00000000-0000-0000-0000-000000000501') <> 'RESOLVED' THEN
    RAISE EXCEPTION 'canonical tender details wrong'; END IF;
  IF (SELECT payment_details->>'doku_status' FROM public.pos_transactions WHERE id='00000000-0000-0000-0000-000000000502') <> 'pending'
     OR (SELECT payment_details->>'unrelated' FROM public.pos_transactions WHERE id='00000000-0000-0000-0000-000000000502') <> 'row' THEN
    RAISE EXCEPTION 'unrelated tender was modified'; END IF;
END $$;

DELETE FROM public.invoices WHERE invoice_number='INV-CON' AND id='00000000-0000-0000-0000-000000000701';
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF r->>'ok' = 'true' THEN RAISE EXCEPTION 'zero mapping mutated state: %', r; END IF;
END $$;

INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('00000000-0000-0000-0000-000000000702','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000502','INV-CON',150000),
       ('00000000-0000-0000-0000-000000000703','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000501','INV-CON',150000) ON CONFLICT (id) DO NOTHING;
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF r->>'reason' <> 'invoice_mapping_ambiguous' THEN RAISE EXCEPTION 'ambiguous mapping not rejected: %', r; END IF;
END $$;

DELETE FROM public.invoices WHERE invoice_number='INV-CON';
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('00000000-0000-0000-0000-000000000704','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000502','INV-CON',150000);
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF r->>'reason' <> 'tender_mismatch' THEN RAISE EXCEPTION 'wrong mapping not rejected: %', r; END IF;
END $$;

ROLLBACK;
