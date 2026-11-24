-- W01 additive schema/recovery support. Verified against deployed baseline:
-- pos_transactions.payment_method CHECK had no 'doku'; status CHECK had only
-- completed/refunded. Backward compatible: existing rows default to settled.
BEGIN;

ALTER TABLE public.pos_transactions
  DROP CONSTRAINT IF EXISTS pos_transactions_payment_method_check;
ALTER TABLE public.pos_transactions
  ADD CONSTRAINT pos_transactions_payment_method_check
  CHECK (payment_method IN ('cash','qris','transfer','debit','split','doku'));

ALTER TABLE public.pos_transactions
  ADD COLUMN IF NOT EXISTS settlement_status text NOT NULL DEFAULT 'settled'
  CHECK (settlement_status IN ('pending','settled','refunded','failed'));

ALTER TABLE public.payment_intents
  DROP CONSTRAINT IF EXISTS payment_intents_status_check;
ALTER TABLE public.payment_intents
  ADD CONSTRAINT payment_intents_status_check
  CHECK (status IN ('intent','claiming','provider_created'));
ALTER TABLE public.payment_intents
  ADD COLUMN IF NOT EXISTS doku_request_id TEXT;

-- Exclusive lease: only one caller may invoke the external checkout for an intent.
CREATE OR REPLACE FUNCTION public.claim_payment_intent(p_key TEXT, p_lease_seconds INT DEFAULT 60)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.payment_intents%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.payment_intents WHERE idempotency_key=p_key FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_intent'); END IF;
  IF v_row.status = 'provider_created' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_created',
      'payment_url', v_row.payment_url, 'invoice', v_row.invoice_number,
      'doku_request_id', v_row.doku_request_id);
  END IF;
  IF v_row.status = 'claiming' AND v_row.updated_at > now() - (p_lease_seconds || ' seconds')::interval THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'lease_held');
  END IF;
  UPDATE public.payment_intents
     SET status='claiming', updated_at=now(),
         doku_request_id = coalesce(doku_request_id, 'DOI-' || md5(p_key || '-' || invoice_number))
   WHERE idempotency_key=p_key;
  RETURN jsonb_build_object('ok', true, 'invoice', v_row.invoice_number,
    'doku_request_id', coalesce(v_row.doku_request_id, 'DOI-' || md5(p_key || '-' || v_row.invoice_number)));
END; $$;

-- Online finalize: exact invoice/venue/amount via invoices→pos_transactions, not reference only.
CREATE OR REPLACE FUNCTION public.finalize_doku_refund(p_key TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_attempt public.doku_refund_attempts%ROWTYPE;
  v_txn public.pos_transactions%ROWTYPE;
  v_payment public.payment_records%ROWTYPE;
  v_inv_count INT;
  v_inv_number TEXT;
  v_venue uuid;
BEGIN
  SELECT * INTO v_attempt FROM public.doku_refund_attempts WHERE idempotency_key=p_key FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_attempt'); END IF;
  IF v_attempt.status='settled' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'refund_id', v_attempt.provider_refund_id);
  END IF;
  IF v_attempt.status <> 'pending' OR coalesce(v_attempt.provider_result->>'status','') <> 'SUCCESS' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_ready');
  END IF;
  SELECT * INTO v_txn FROM public.pos_transactions WHERE id=v_attempt.pos_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_transaction'); END IF;
  IF v_txn.status='refunded' THEN
    UPDATE public.doku_refund_attempts SET status='settled', updated_at=now() WHERE idempotency_key=p_key;
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'refund_id', v_attempt.provider_refund_id);
  END IF;

  -- Exact correlation: one invoice, matching venue and amount.
  SELECT venue_id INTO v_venue FROM public.shifts WHERE id=v_txn.shift_id;
  SELECT count(*), min(i.invoice_number) INTO v_inv_count, v_inv_number
    FROM public.invoices i WHERE i.pos_transaction_id=v_txn.id
     AND i.invoice_number = v_attempt.original_invoice
     AND i.venue_id = v_venue;
  IF v_inv_count <> 1 THEN RETURN jsonb_build_object('ok', false, 'reason', 'invoice_scope'); END IF;
  SELECT * INTO v_payment FROM public.payment_records
   WHERE doku_invoice_id=v_inv_number AND status='paid' AND amount=v_txn.amount FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'ineligible'); END IF;

  UPDATE public.pos_transactions
     SET status='refunded', settlement_status='refunded',
         payment_details=coalesce(payment_details,'{}'::jsonb) || jsonb_build_object(
           'refund_reason', v_attempt.provider_result->>'reason',
           'refund_at', now(), 'refund_id', v_attempt.provider_refund_id)
   WHERE id=v_txn.id;
  IF v_txn.booking_id IS NOT NULL THEN UPDATE public.bookings SET status='cancelled' WHERE id=v_txn.booking_id; END IF;
  INSERT INTO public.refunds (pos_transaction_id, requested_by, reason, amount, status, resolved_at)
  VALUES (v_txn.id, v_attempt.requested_by_user_id,
          coalesce(v_attempt.provider_result->>'reason','Refund'), v_txn.amount, 'approved', now());
  UPDATE public.payment_records SET status='refunded' WHERE id=v_payment.id;
  UPDATE public.doku_refund_attempts SET status='settled', updated_at=now() WHERE idempotency_key=p_key;
  RETURN jsonb_build_object('ok', true, 'refund_id', v_attempt.provider_refund_id, 'duplicate', false);
END; $$;

-- Offline/cash refund has no provider invoice: separate invariant, no DOKU dependency.
CREATE OR REPLACE FUNCTION public.finalize_offline_refund(p_key TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_attempt public.doku_refund_attempts%ROWTYPE; v_txn public.pos_transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_attempt FROM public.doku_refund_attempts WHERE idempotency_key=p_key FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_attempt'); END IF;
  IF v_attempt.status='settled' THEN RETURN jsonb_build_object('ok', true, 'duplicate', true); END IF;
  SELECT * INTO v_txn FROM public.pos_transactions WHERE id=v_attempt.pos_transaction_id FOR UPDATE;
  IF NOT FOUND OR v_txn.status <> 'completed' OR v_attempt.status <> 'pending'
     OR coalesce(v_attempt.provider_result->>'status','') <> 'SUCCESS'
     OR v_txn.payment_method IN ('doku','qris','transfer','debit') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'ineligible');
  END IF;
  UPDATE public.pos_transactions SET status='refunded', settlement_status='refunded'
    WHERE id=v_txn.id;
  IF v_txn.booking_id IS NOT NULL THEN UPDATE public.bookings SET status='cancelled' WHERE id=v_txn.booking_id; END IF;
  INSERT INTO public.refunds (pos_transaction_id, requested_by, reason, amount, status, resolved_at)
  VALUES (v_txn.id, v_attempt.requested_by_user_id, 'Refund tunai', v_txn.amount, 'approved', now());
  UPDATE public.doku_refund_attempts SET status='settled', updated_at=now() WHERE idempotency_key=p_key;
  RETURN jsonb_build_object('ok', true, 'duplicate', false);
END; $$;

-- Keep settlement_status in sync when the accepted callback RPC writes SUCCESS.
CREATE OR REPLACE FUNCTION public.sync_pos_settlement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(NEW.payment_details->>'doku_status','') = 'SUCCESS'
     AND NEW.settlement_status = 'pending' THEN
    NEW.settlement_status := 'settled';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_sync_pos_settlement ON public.pos_transactions;
CREATE TRIGGER trg_sync_pos_settlement BEFORE UPDATE ON public.pos_transactions
  FOR EACH ROW EXECUTE FUNCTION public.sync_pos_settlement();

REVOKE ALL ON FUNCTION public.claim_payment_intent(TEXT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_doku_refund(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_offline_refund(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_payment_intent(TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_doku_refund(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_offline_refund(TEXT) TO service_role;
COMMIT;
