-- W01: atomic server-side checkout correlation BEFORE any external provider call.
BEGIN;
CREATE OR REPLACE FUNCTION public.prepare_checkout(
  p_key TEXT, p_ref_type TEXT, p_ref_id UUID, p_pos_id UUID,
  p_amount NUMERIC, p_venue_id UUID, p_user_id UUID
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_invoice TEXT; v_owner UUID; v_venue UUID; v_ref_amount NUMERIC;
        v_pos_ref_type TEXT; v_pos_ref_id UUID; v_pos_booking UUID;
        v_pos_method TEXT; v_pos_status TEXT; v_pos_settlement TEXT;
        v_pos_venue UUID; v_pos_amount NUMERIC; v_req TEXT;
BEGIN
  IF p_ref_type = 'booking' THEN
    SELECT user_id, venue_id, final_price INTO v_owner, v_venue, v_ref_amount
      FROM public.bookings WHERE id = p_ref_id FOR UPDATE;
  ELSIF p_ref_type = 'membership' THEN
    SELECT m.user_id, m.venue_id, p.price INTO v_owner, v_venue, v_ref_amount
      FROM public.members m JOIN public.membership_plans p ON p.id = m.plan_id
     WHERE m.id = p_ref_id FOR UPDATE;
  ELSE RETURN jsonb_build_object('ok', false, 'reason', 'bad_reference_type'); END IF;
  IF NOT FOUND OR v_owner IS DISTINCT FROM p_user_id OR v_venue IS DISTINCT FROM p_venue_id
     OR v_ref_amount IS DISTINCT FROM p_amount THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'reference_mismatch');
  END IF;

  IF p_pos_id IS NOT NULL THEN
    SELECT s.venue_id, t.amount, t.reference_type, t.reference_id, t.booking_id,
           t.payment_method, t.status, t.settlement_status
      INTO v_pos_venue, v_pos_amount, v_pos_ref_type, v_pos_ref_id, v_pos_booking,
           v_pos_method, v_pos_status, v_pos_settlement
      FROM public.pos_transactions t JOIN public.shifts s ON s.id = t.shift_id
     WHERE t.id = p_pos_id FOR UPDATE;
    IF NOT FOUND OR v_pos_venue IS DISTINCT FROM p_venue_id OR v_pos_amount IS DISTINCT FROM p_amount
       OR v_pos_ref_type IS DISTINCT FROM p_ref_type OR v_pos_ref_id IS DISTINCT FROM p_ref_id
       OR v_pos_booking IS DISTINCT FROM (CASE WHEN p_ref_type='booking' THEN p_ref_id ELSE NULL END)
       OR v_pos_method <> 'doku' OR v_pos_status <> 'completed'
       OR v_pos_settlement NOT IN ('pending','settled') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'pos_mismatch');
    END IF;
  END IF;

  -- Reuse an existing intent so replays return the SAME canonical invoice.
  SELECT invoice_number, doku_request_id INTO v_invoice, v_req
    FROM public.payment_intents WHERE idempotency_key = p_key FOR UPDATE;
  IF FOUND THEN
    IF EXISTS (SELECT 1 FROM public.payment_intents WHERE idempotency_key=p_key
      AND (reference_type IS DISTINCT FROM p_ref_type OR reference_id IS DISTINCT FROM p_ref_id
           OR user_id IS DISTINCT FROM p_user_id OR venue_id IS DISTINCT FROM p_venue_id
           OR amount IS DISTINCT FROM p_amount)) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'replay_identity_mismatch');
    END IF;
    IF p_pos_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.invoices i
      WHERE i.invoice_number = v_invoice AND i.pos_transaction_id IS DISTINCT FROM p_pos_id) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'replay_pos_mismatch');
    END IF;
  ELSE
    v_invoice := 'INV-' || replace(gen_random_uuid()::text, '-', '');
    v_req := 'DOI-' || md5(p_key || '-' || v_invoice);
    INSERT INTO public.payment_intents (idempotency_key, reference_type, reference_id,
      user_id, venue_id, amount, invoice_number, status, doku_request_id)
    VALUES (p_key, p_ref_type, p_ref_id, p_user_id, p_venue_id, p_amount,
            v_invoice, 'intent', v_req);
  END IF;

  INSERT INTO public.payment_records (user_id, venue_id, reference_type, reference_id,
    amount, status, doku_invoice_id)
  SELECT p_user_id, p_venue_id, p_ref_type, p_ref_id, p_amount, 'pending', v_invoice
   WHERE NOT EXISTS (SELECT 1 FROM public.payment_records WHERE doku_invoice_id = v_invoice);

  IF p_pos_id IS NOT NULL THEN
    INSERT INTO public.invoices (venue_id, pos_transaction_id, invoice_number, total_amount)
    SELECT p_venue_id, p_pos_id, v_invoice, p_amount
     WHERE NOT EXISTS (SELECT 1 FROM public.invoices WHERE invoice_number = v_invoice);
  END IF;

  RETURN jsonb_build_object('ok', true, 'invoice', v_invoice, 'request_id', v_req,
    'payment_url', (SELECT payment_url FROM public.payment_intents WHERE idempotency_key = p_key));
END; $$;
REVOKE ALL ON FUNCTION public.prepare_checkout(TEXT, TEXT, UUID, UUID, NUMERIC, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_checkout(TEXT, TEXT, UUID, UUID, NUMERIC, UUID, UUID) TO service_role;
COMMIT;
