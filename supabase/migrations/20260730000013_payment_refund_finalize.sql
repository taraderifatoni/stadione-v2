-- W01 / S3 — atomic refund finalize + reconciliation. Additive, expand-only.
BEGIN;

CREATE OR REPLACE FUNCTION public.finalize_doku_refund(p_key TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_attempt public.doku_refund_attempts%ROWTYPE;
  v_txn public.pos_transactions%ROWTYPE;
  v_payment public.payment_records%ROWTYPE;
BEGIN
  SELECT * INTO v_attempt FROM public.doku_refund_attempts
    WHERE idempotency_key = p_key FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_attempt'); END IF;
  IF v_attempt.status = 'settled' THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true,
                              'refund_id', v_attempt.provider_refund_id);
  END IF;
  IF v_attempt.status <> 'pending'
     OR coalesce(v_attempt.provider_result ->> 'status', '') <> 'SUCCESS' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_ready');
  END IF;

  SELECT * INTO v_txn FROM public.pos_transactions
    WHERE id = v_attempt.pos_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_transaction'); END IF;
  IF v_txn.status = 'refunded' THEN
    UPDATE public.doku_refund_attempts SET status='settled', updated_at=now()
      WHERE idempotency_key=p_key;
    RETURN jsonb_build_object('ok', true, 'duplicate', true,
                              'refund_id', v_attempt.provider_refund_id);
  END IF;

  -- Eligibility: exact paid invoice correlates to this POS transaction.
  SELECT * INTO v_payment FROM public.payment_records
    WHERE reference_id = v_txn.reference_id AND status = 'paid'
      AND doku_invoice_id = v_attempt.provider_result ->> 'original_invoice_number'
    FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'ineligible'); END IF;

  UPDATE public.pos_transactions
     SET status='refunded',
         payment_details=coalesce(payment_details,'{}'::jsonb) || jsonb_build_object(
           'refund_reason', v_attempt.provider_result ->> 'reason',
           'refund_at', now(),
           'refund_id', v_attempt.provider_refund_id)
   WHERE id = v_txn.id;
  IF v_txn.booking_id IS NOT NULL THEN
    UPDATE public.bookings SET status='cancelled' WHERE id = v_txn.booking_id;
  END IF;
  INSERT INTO public.refunds (pos_transaction_id, requested_by, reason, amount, status, resolved_at)
  VALUES (v_txn.id, v_attempt.requested_by_user_id,
          coalesce(v_attempt.provider_result ->> 'reason', 'Refund'),
          v_txn.amount, 'approved', now());
  UPDATE public.payment_records SET status='refunded' WHERE id = v_payment.id;
  UPDATE public.doku_refund_attempts
     SET status='settled', updated_at=now() WHERE idempotency_key=p_key;
  RETURN jsonb_build_object('ok', true, 'refund_id', v_attempt.provider_refund_id,
                            'duplicate', false);
END;
$$;

ALTER TABLE public.doku_refund_attempts ADD COLUMN IF NOT EXISTS requested_by_user_id UUID;
ALTER TABLE public.doku_refund_attempts ADD COLUMN IF NOT EXISTS original_invoice TEXT;

REVOKE ALL ON FUNCTION public.finalize_doku_refund(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_doku_refund(TEXT) TO service_role;
COMMIT;
