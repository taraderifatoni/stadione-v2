-- Authoritative, read-only refund preflight. Must run BEFORE any provider call or attempt write.
-- Returns a complete trace so the route can reject with zero provider submissions / zero settlement writes.
BEGIN;

CREATE OR REPLACE FUNCTION public.w01_refund_preflight(
  p_pos_transaction_id uuid,
  p_user_id uuid,
  p_expected_invoice text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_txn public.pos_transactions%ROWTYPE;
  v_venue uuid;
  v_payment public.payment_records%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_inv_count int := 0;
  v_pay_count int := 0;
  v_existing int := 0;
  v_role text;
BEGIN
  SELECT * INTO v_txn FROM public.pos_transactions WHERE id=p_pos_transaction_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'tender_missing');
  END IF;
  SELECT venue_id INTO v_venue FROM public.shifts WHERE id=v_txn.shift_id;
  IF v_venue IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'venue_missing');
  END IF;
  SELECT role INTO v_role FROM public.venue_roles
   WHERE venue_id=v_venue AND user_id=p_user_id;
  IF coalesce(v_role,'') NOT IN ('owner','manager') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authorized');
  END IF;
  IF v_txn.amount IS NULL OR v_txn.amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_amount');
  END IF;
  IF v_txn.status IS DISTINCT FROM 'completed' OR v_txn.settlement_status IS DISTINCT FROM 'settled' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'source_not_paid',
      'tender_status', v_txn.status, 'settlement_status', v_txn.settlement_status);
  END IF;

  -- An existing attempt for THIS idempotency key is the durable reconciliation identity,
  -- not a duplicate refund; other live attempts on the same tender are refused.
  SELECT count(*) INTO v_existing FROM public.doku_refund_attempts
   WHERE pos_transaction_id=p_pos_transaction_id AND status IN ('pending','settled')
     AND idempotency_key IS DISTINCT FROM p_idempotency_key;
  IF v_existing > 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'refund_already_started');
  END IF;

  -- Offline tender: no DOKU invoice is required, but the same venue/amount/state checks apply.
  IF v_txn.payment_method IN ('cash','split') THEN
    RETURN jsonb_build_object('ok', true, 'reason', 'offline_eligible',
      'venue_id', v_venue::text, 'tender_id', v_txn.id::text, 'amount', v_txn.amount,
      'payment_method', v_txn.payment_method, 'booking_id',
      coalesce(v_txn.booking_id::text,''), 'invoice', NULL, 'online', false,
      'reference_type', coalesce(v_txn.reference_type::text,''),
      'reference_id', coalesce(v_txn.reference_id::text,''));
  END IF;

  IF v_txn.payment_method NOT IN ('doku','qris','transfer','debit') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unsupported_method');
  END IF;

  -- A paid payment for the same reference at another venue is an explicit foreign-venue reject.
  SELECT count(*) INTO v_pay_count FROM public.payment_records
   WHERE reference_id=v_txn.reference_id AND reference_type=v_txn.reference_type
     AND status='paid' AND venue_id IS DISTINCT FROM v_venue;
  IF v_pay_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'foreign_venue', 'payment_count', v_pay_count);
  END IF;

  -- Exactly one paid payment record with the same venue, reference and amount.
  SELECT count(*) INTO v_pay_count FROM public.payment_records
   WHERE reference_id=v_txn.reference_id AND reference_type=v_txn.reference_type
     AND venue_id=v_venue AND amount=v_txn.amount AND status='paid';
  IF v_pay_count <> 1 THEN
    RETURN jsonb_build_object('ok', false, 'reason',
      CASE WHEN v_pay_count = 0 THEN 'payment_not_paid' ELSE 'payment_ambiguous' END,
      'payment_count', v_pay_count);
  END IF;
  SELECT * INTO v_payment FROM public.payment_records
   WHERE reference_id=v_txn.reference_id AND reference_type=v_txn.reference_type
     AND venue_id=v_venue AND amount=v_txn.amount AND status='paid'
   ORDER BY id LIMIT 1;
  IF v_payment.doku_invoice_id IS NULL OR btrim(v_payment.doku_invoice_id) = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invoice_missing');
  END IF;
  IF p_expected_invoice IS NOT NULL
     AND p_expected_invoice IS DISTINCT FROM v_payment.doku_invoice_id THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invoice_mismatch');
  END IF;
  SELECT count(*) INTO v_existing FROM public.payment_records
   WHERE doku_invoice_id=v_payment.doku_invoice_id
     AND (reference_id IS DISTINCT FROM v_txn.reference_id
          OR reference_type IS DISTINCT FROM v_txn.reference_type
          OR venue_id IS DISTINCT FROM v_venue
          OR amount IS DISTINCT FROM v_txn.amount);
  IF v_existing > 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'correlation_mismatch');
  END IF;

  -- Exactly one invoice mapping to this tender, same invoice number and venue.
  SELECT count(*) INTO v_inv_count FROM public.invoices
   WHERE pos_transaction_id=v_txn.id AND venue_id=v_venue
     AND invoice_number=v_payment.doku_invoice_id;
  IF v_inv_count <> 1 THEN
    RETURN jsonb_build_object('ok', false, 'reason',
      CASE WHEN v_inv_count = 0 THEN 'invoice_mapping_missing' ELSE 'invoice_mapping_ambiguous' END,
      'invoice_count', v_inv_count);
  END IF;
  SELECT * INTO v_invoice FROM public.invoices
   WHERE pos_transaction_id=v_txn.id AND venue_id=v_venue
     AND invoice_number=v_payment.doku_invoice_id;
  IF v_invoice.total_amount IS DISTINCT FROM v_txn.amount THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'amount_mismatch',
      'invoice_amount', v_invoice.total_amount, 'tender_amount', v_txn.amount);
  END IF;

  RETURN jsonb_build_object('ok', true, 'reason', 'online_eligible',
    'venue_id', v_venue::text, 'tender_id', v_txn.id::text, 'amount', v_txn.amount,
    'payment_method', v_txn.payment_method, 'booking_id',
    coalesce(v_txn.booking_id::text,''), 'invoice', v_payment.doku_invoice_id,
    'invoice_id', v_invoice.id::text, 'payment_id', v_payment.id::text,
    'online', true, 'reference_type', coalesce(v_txn.reference_type::text,''),
    'reference_id', coalesce(v_txn.reference_id::text,''));
END; $$;

REVOKE ALL ON FUNCTION public.w01_refund_preflight(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.w01_refund_preflight(uuid, uuid, text, text) TO service_role;
COMMIT;
