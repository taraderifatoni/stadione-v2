-- Owned refund-gate invariant proof. Executed ONLY through w01_owned_sql_exec.sh.
-- Authoritative preflight is read-only: every rejection must have ok=false, exact reason,
-- and a byte-identical complete fixture snapshot (tenders/payments/invoices/attempts/refunds).
\i scripts/juara/w01_refund_snapshot_helpers.sql
BEGIN;

INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',150000,'doku','completed','settled','{"orig":"yes"}') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000101','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',150000,'paid','INV-REFUND-OK') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000201','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000001','INV-REFUND-OK',150000) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION pg_temp.w01_expect_reason(p_txn uuid, p_user uuid, p_inv text, p_key text, p_reason text, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r jsonb; b jsonb;
BEGIN
  b := pg_temp.w01_refund_snapshot();
  r := public.w01_refund_preflight(p_txn, p_user, p_inv, p_key);
  IF (r->>'ok') IS DISTINCT FROM 'false' OR (r->>'reason') IS DISTINCT FROM p_reason THEN
    RAISE EXCEPTION '%: expected %, got %', p_label, p_reason, r; END IF;
  PERFORM pg_temp.w01_refund_assert_unchanged(b, pg_temp.w01_refund_snapshot(), p_label);
END $$;

CREATE OR REPLACE FUNCTION pg_temp.w01_expect_ok(p_txn uuid, p_user uuid, p_inv text, p_key text, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r jsonb; b jsonb;
BEGIN
  b := pg_temp.w01_refund_snapshot();
  r := public.w01_refund_preflight(p_txn, p_user, p_inv, p_key);
  IF (r->>'ok') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION '%: got %', p_label, r; END IF;
  PERFORM pg_temp.w01_refund_assert_unchanged(b, pg_temp.w01_refund_snapshot(), p_label);
END $$;

-- canonical owner and manager eligibility; authoritative invoice returned
SELECT pg_temp.w01_expect_ok('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','owner_eligible');
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_refund_preflight('ffffffff-0000-0000-0000-000000000001'::uuid,'92cb0a11-4adf-4c3a-b527-1025a9b95f12'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid');
  IF (r->>'ok') IS DISTINCT FROM 'true' OR (r->>'invoice') IS DISTINCT FROM 'INV-REFUND-OK' THEN
    RAISE EXCEPTION 'authoritative invoice trace wrong: %', r; END IF;
END $$;

SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'7739ed51-5a53-4a44-b2e8-ab8cdc9c310d'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','not_authorized','foreign_user');
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-OTHER','REFUND-ffffffff-valid','invoice_mismatch','wrong_invoice');

-- foreign venue: same reference paid at another venue
INSERT INTO public.shifts(id,venue_id,staff_id,status) VALUES ('dddddddd-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000002','63f97f86-5e15-4ed4-baf2-3719fd5ce322','open') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000002','dddddddd-0000-0000-0000-000000000002','booking','eeeeeeee-0000-0000-0000-000000000001',150000,'doku','completed','settled','{}') ON CONFLICT (id) DO NOTHING;
-- caller is an owner of venue 2, so this reaches the authoritative venue/payment correlation check
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000002'::uuid,'7739ed51-5a53-4a44-b2e8-ab8cdc9c310d'::uuid,'INV-REFUND-OK','REFUND-ffffffff-foreign','foreign_venue','foreign_venue');

-- unpaid / failed source
UPDATE public.payment_records SET status='pending' WHERE id='ffffffff-0000-0000-0000-000000000101';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','payment_not_paid','unpaid_source');
UPDATE public.payment_records SET status='refunded' WHERE id='ffffffff-0000-0000-0000-000000000101';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','payment_not_paid','refunded_source');
UPDATE public.payment_records SET status='paid' WHERE id='ffffffff-0000-0000-0000-000000000101';
UPDATE public.pos_transactions SET status='refunded' WHERE id='ffffffff-0000-0000-0000-000000000001';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','source_not_paid','refunded_tender');
UPDATE public.pos_transactions SET status='completed', settlement_status='pending' WHERE id='ffffffff-0000-0000-0000-000000000001';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','source_not_paid','unsettled_tender');
UPDATE public.pos_transactions SET settlement_status='settled' WHERE id='ffffffff-0000-0000-0000-000000000001';

-- invalid amount
UPDATE public.pos_transactions SET amount=0 WHERE id='ffffffff-0000-0000-0000-000000000001';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','invalid_amount','invalid_amount');
UPDATE public.pos_transactions SET amount=150000 WHERE id='ffffffff-0000-0000-0000-000000000001';

-- correlation mismatch: a second payment row with the same invoice but different reference
INSERT INTO public.payment_records(id,user_id,venue_id,reference_type,reference_id,amount,status,doku_invoice_id)
VALUES ('ffffffff-0000-0000-0000-000000000102','7739ed51-5a53-4a44-b2e8-ab8cdc9c310d','aaaaaaaa-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000002',150000,'paid','INV-REFUND-OK') ON CONFLICT (id) DO NOTHING;
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','correlation_mismatch','correlation_mismatch');
DELETE FROM public.payment_records WHERE id='ffffffff-0000-0000-0000-000000000102';

-- wrong tender mapping: invoice absent for this tender
DELETE FROM public.invoices WHERE id='ffffffff-0000-0000-0000-000000000201';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','invoice_mapping_missing','wrong_tender');
INSERT INTO public.invoices(id,venue_id,pos_transaction_id,invoice_number,total_amount)
VALUES ('ffffffff-0000-0000-0000-000000000201','aaaaaaaa-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000001','INV-REFUND-OK',150000) ON CONFLICT (id) DO NOTHING;

-- amount mismatch between invoice and tender
UPDATE public.invoices SET total_amount=1 WHERE id='ffffffff-0000-0000-0000-000000000201';
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','amount_mismatch','amount_mismatch');
UPDATE public.invoices SET total_amount=150000 WHERE id='ffffffff-0000-0000-0000-000000000201';

-- a live attempt for the SAME tender under another key blocks a second refund
INSERT INTO public.doku_refund_attempts(idempotency_key,pos_transaction_id,status,requested_by_user_id,original_invoice,provider_result)
VALUES ('REFUND-ffffffff-other','ffffffff-0000-0000-0000-000000000001','pending','63f97f86-5e15-4ed4-baf2-3719fd5ce322','INV-REFUND-OK','{"status":"PROCESSING"}') ON CONFLICT (idempotency_key) DO NOTHING;
SELECT pg_temp.w01_expect_reason('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-valid','refund_already_started','duplicate_refund');
-- the SAME key remains the durable reconciliation identity
SELECT pg_temp.w01_expect_ok('ffffffff-0000-0000-0000-000000000001'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,'INV-REFUND-OK','REFUND-ffffffff-other','same_identity_reconcile');

-- offline tender: no invoice needed, still venue/amount/state checked
INSERT INTO public.pos_transactions(id,shift_id,reference_type,reference_id,amount,payment_method,status,settlement_status,payment_details)
VALUES ('ffffffff-0000-0000-0000-000000000003','dddddddd-0000-0000-0000-000000000001','booking','eeeeeeee-0000-0000-0000-000000000001',75000,'cash','completed','settled','{}') ON CONFLICT (id) DO NOTHING;
DO $$
DECLARE r jsonb;
BEGIN
  r := public.w01_refund_preflight('ffffffff-0000-0000-0000-000000000003'::uuid,'63f97f86-5e15-4ed4-baf2-3719fd5ce322'::uuid,NULL,'REFUND-ffffffff-cash');
  IF (r->>'ok') IS DISTINCT FROM 'true' OR (r->>'online') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'offline preflight failed: %', r; END IF;
END $$;

-- finalize is exactly-once at the DB boundary: second call is a duplicate, refunds row stays 1
INSERT INTO public.doku_refund_attempts(idempotency_key,pos_transaction_id,status,requested_by_user_id,original_invoice,provider_result)
VALUES ('REFUND-ffffffff-finalize','ffffffff-0000-0000-0000-000000000001','pending','63f97f86-5e15-4ed4-baf2-3719fd5ce322','INV-REFUND-OK','{"status":"SUCCESS","refund_id":"RF-1","reason":"gate test"}') ON CONFLICT (idempotency_key) DO NOTHING;
DO $$
DECLARE r1 jsonb; r2 jsonb; n int;
BEGIN
  r1 := public.finalize_doku_refund('REFUND-ffffffff-finalize');
  r2 := public.finalize_doku_refund('REFUND-ffffffff-finalize');
  IF (r1->>'ok') IS DISTINCT FROM 'true' OR (r1->>'duplicate') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'first finalize wrong: %', r1; END IF;
  IF (r2->>'ok') IS DISTINCT FROM 'true' OR (r2->>'duplicate') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'second finalize not duplicate: %', r2; END IF;
  SELECT count(*) INTO n FROM public.refunds WHERE pos_transaction_id='ffffffff-0000-0000-0000-000000000001';
  IF n <> 1 THEN RAISE EXCEPTION 'refunds row count %', n; END IF;
END $$;

\echo W01_REFUND_GATE_ASSERTIONS_PASS
ROLLBACK;
