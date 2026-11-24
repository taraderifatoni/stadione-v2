-- Null-safe, state-snapshot assertions. Run with ON_ERROR_STOP=1; any wrong result aborts.
\set VERBOSITY verbose
BEGIN;
ALTER TABLE public.invoices DROP CONSTRAINT invoices_invoice_number_key;

INSERT INTO public.bookings(id,venue_id,court_slot_id,user_id,booking_date,start_time,end_time,total_hours,base_price,final_price,status)
VALUES ('00000000-0000-0000-0000-000000000401','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000003','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',DATE '2026-11-27','10:00','12:00',2,150000,150000,'pending'),
       ('00000000-0000-0000-0000-000000000402','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d',DATE '2026-11-28','10:00','12:00',2,150000,150000,'pending') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('00000000-0000-0000-0000-000000000501','dddddddd-0000-0000-0000-000000000001','booking','00000000-0000-0000-0000-000000000401',150000,'doku','completed','pending','{"keep_me":"yes"}'),
       ('00000000-0000-0000-0000-000000000502','dddddddd-0000-0000-0000-000000000001','booking','00000000-0000-0000-0000-000000000402',150000,'doku','completed','pending','{"unrelated":"row","doku_status":"PENDING"}') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_id,reference_type,amount,status,doku_invoice_id)
VALUES ('00000000-0000-0000-0000-000000000601','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000401','booking',150000,'paid','INV-CON') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('00000000-0000-0000-0000-000000000701','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000501','INV-CON',150000) ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE snap_before AS
 SELECT id, status, payment_details FROM public.pos_transactions WHERE id IN ('00000000-0000-0000-0000-000000000501','00000000-0000-0000-0000-000000000502');

-- canonical: exact mapped tender change, unrelated tender byte-identical
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF (r->>'ok') IS DISTINCT FROM 'true' OR (r->>'tender_id') IS DISTINCT FROM '00000000-0000-0000-0000-000000000501' THEN
    RAISE EXCEPTION 'canonical mapping failed: %', r; END IF;
  IF (SELECT payment_details->>'keep_me' FROM public.pos_transactions WHERE id='00000000-0000-0000-0000-000000000501') IS DISTINCT FROM 'yes'
     OR (SELECT payment_details->>'doku_status' FROM public.pos_transactions WHERE id='00000000-0000-0000-0000-000000000501') IS DISTINCT FROM 'RESOLVED' THEN
    RAISE EXCEPTION 'canonical tender details wrong'; END IF;
  IF EXISTS (SELECT 1 FROM snap_before b JOIN public.pos_transactions a USING (id)
             WHERE a.id='00000000-0000-0000-0000-000000000502'
               AND a.payment_details IS DISTINCT FROM b.payment_details) THEN
    RAISE EXCEPTION 'unrelated tender was modified'; END IF;
END $$;

-- reset mapped tender sentinel for negative cases; snapshot again
UPDATE public.pos_transactions SET payment_details='{"keep_me":"yes","doku_status":"PENDING"}'::jsonb WHERE id='00000000-0000-0000-0000-000000000501';
CREATE TEMP TABLE snap_neg AS
 SELECT id, status, payment_details FROM public.pos_transactions WHERE id IN ('00000000-0000-0000-0000-000000000501','00000000-0000-0000-0000-000000000502');

DELETE FROM public.invoices WHERE invoice_number='INV-CON';
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF (r->>'ok') IS DISTINCT FROM 'false' OR (r->>'reason') IS DISTINCT FROM 'invoice_mapping_ambiguous' THEN
    RAISE EXCEPTION 'zero mapping wrong response: %', r; END IF;
  IF EXISTS (SELECT 1 FROM snap_neg b JOIN public.pos_transactions a USING (id)
             WHERE a.payment_details IS DISTINCT FROM b.payment_details OR a.status IS DISTINCT FROM b.status) THEN
    RAISE EXCEPTION 'zero mapping mutated state'; END IF;
END $$;

INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('00000000-0000-0000-0000-000000000702','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000501','INV-CON',150000),
       ('00000000-0000-0000-0000-000000000703','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000502','INV-CON',150000) ON CONFLICT (id) DO NOTHING;
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF (r->>'reason') IS DISTINCT FROM 'invoice_mapping_ambiguous' THEN RAISE EXCEPTION 'ambiguous mapping: %', r; END IF;
  IF EXISTS (SELECT 1 FROM snap_neg b JOIN public.pos_transactions a USING (id)
             WHERE a.payment_details IS DISTINCT FROM b.payment_details OR a.status IS DISTINCT FROM b.status) THEN
    RAISE EXCEPTION 'ambiguous mapping mutated state'; END IF;
END $$;

DELETE FROM public.invoices WHERE invoice_number='INV-CON';
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('00000000-0000-0000-0000-000000000704','aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000502','INV-CON',150000);
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_resolve_checkout('INV-CON','00000000-0000-0000-0000-000000000401','paid');
  IF (r->>'reason') IS DISTINCT FROM 'tender_mismatch' THEN RAISE EXCEPTION 'wrong mapping: %', r; END IF;
  IF EXISTS (SELECT 1 FROM snap_neg b JOIN public.pos_transactions a USING (id)
             WHERE a.payment_details IS DISTINCT FROM b.payment_details OR a.status IS DISTINCT FROM b.status) THEN
    RAISE EXCEPTION 'wrong mapping mutated state'; END IF;
END $$;

ROLLBACK;
