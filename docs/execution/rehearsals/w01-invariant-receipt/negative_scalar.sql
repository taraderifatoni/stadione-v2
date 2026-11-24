-- Shared complete-state snapshot helpers for W01 resolver invariant proofs.
-- Concatenated by w01_run_invariant_receipt.sh into every proof; scoped to owned QA fixture IDs.
CREATE OR REPLACE FUNCTION pg_temp.w01_snapshot() RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'bookings', (SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.id::text), '[]'::jsonb)
                   FROM public.bookings b WHERE b.id IN
                     ('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000402')),
    'payments', (SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.id::text), '[]'::jsonb)
                   FROM public.payment_records p WHERE p.id='00000000-0000-0000-0000-000000000601'),
    'invoices', (SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.id::text), '[]'::jsonb)
                   FROM public.invoices i WHERE i.id IN
                     ('00000000-0000-0000-0000-000000000701','00000000-0000-0000-0000-000000000702',
                      '00000000-0000-0000-0000-000000000703','00000000-0000-0000-0000-000000000704')),
    'tenders', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.id::text), '[]'::jsonb)
                  FROM public.pos_transactions t WHERE t.id IN
                    ('00000000-0000-0000-0000-000000000501','00000000-0000-0000-0000-000000000502'))
  );
$$;

CREATE OR REPLACE FUNCTION pg_temp.w01_assert_unchanged(before jsonb, after jsonb, label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF before IS DISTINCT FROM after THEN
    RAISE EXCEPTION '%: complete fixture state changed', label;
  END IF;
END $$;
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
-- NEGATIVE CONTROL (NON-JSON): deliberately change booking.status and tender.amount,
-- fields not covered by the earlier id/status/payment_details-only comparison.
-- This proof MUST fail with `scalar_mutation_detected`.
CREATE TEMP TABLE snap_state AS SELECT pg_temp.w01_snapshot() AS s;
DO $$
BEGIN
  IF pg_temp.w01_snapshot() IS NOT DISTINCT FROM (SELECT s FROM snap_state) THEN
    RAISE EXCEPTION 'negative_control_broken: no baseline'; END IF;
  UPDATE public.bookings SET status='cancelled' WHERE id='00000000-0000-0000-0000-000000000401';
  UPDATE public.pos_transactions SET amount=99999 WHERE id='00000000-0000-0000-0000-000000000502';
  PERFORM pg_temp.w01_assert_unchanged((SELECT s FROM snap_state), pg_temp.w01_snapshot(), 'scalar_mutation_detected');
  RAISE EXCEPTION 'negative_control_broken: non-JSON mutation not detected';
END $$;
ROLLBACK;
