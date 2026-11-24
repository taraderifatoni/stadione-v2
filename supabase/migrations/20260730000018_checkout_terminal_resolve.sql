-- Atomic, correlation-checked terminal resolution + operation-scoped unpaid reservation compensation.
BEGIN;

CREATE OR REPLACE FUNCTION public.w01_resolve_checkout(
  p_invoice text, p_booking_id uuid, p_expected_status text
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rec public.payment_records%ROWTYPE;
  v_tender public.pos_transactions%ROWTYPE;
  v_maps int := 0;
  v_updated int := 0;
  v_book_updated int := 0;
BEGIN
  IF p_invoice IS NULL OR p_booking_id IS NULL OR p_expected_status NOT IN ('paid','failed','refunded') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_arguments');
  END IF;

  SELECT * INTO v_rec FROM public.payment_records
   WHERE doku_invoice_id = p_invoice AND reference_id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_matching_correlation'); END IF;
  IF v_rec.status IS DISTINCT FROM p_expected_status THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'status_changed', 'current_status', v_rec.status);
  END IF;

  -- Canonical invoice -> POS tender mapping must be unique and point at this booking.
  SELECT count(*) INTO v_maps FROM public.invoices i
   WHERE i.invoice_number = p_invoice AND i.pos_transaction_id IS NOT NULL;
  IF v_maps <> 1 THEN RETURN jsonb_build_object('ok', false, 'reason', 'invoice_mapping_ambiguous', 'maps', v_maps); END IF;

  SELECT pt.* INTO v_tender FROM public.invoices i
    JOIN public.pos_transactions pt ON pt.id = i.pos_transaction_id
   WHERE i.invoice_number = p_invoice FOR UPDATE OF pt;
  IF NOT FOUND OR v_tender.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'tender_missing');
  END IF;
  IF v_tender.reference_id IS DISTINCT FROM p_booking_id
     OR v_tender.payment_method IS DISTINCT FROM 'doku' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'tender_mismatch');
  END IF;

  UPDATE public.pos_transactions
     SET payment_details = COALESCE(payment_details, '{}'::jsonb) || jsonb_build_object(
           'doku_status', 'RESOLVED', 'resolved_status', p_expected_status,
           'invoice', p_invoice, 'reference_id', p_booking_id::text)
   WHERE id = v_tender.id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN RAISE EXCEPTION 'terminal_resolve_write_count %', v_updated; END IF;

  IF p_expected_status = 'failed' THEN
    UPDATE public.bookings SET status = 'cancelled'
     WHERE id = p_booking_id AND status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM public.pos_transactions pt
                        WHERE pt.reference_id = p_booking_id AND pt.settlement_status = 'settled');
    GET DIAGNOSTICS v_book_updated = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object('ok', true, 'invoice', p_invoice,
    'reference_id', p_booking_id::text, 'status', p_expected_status,
    'tender_id', v_tender.id, 'booking_updated', v_book_updated);
END; $$;

CREATE OR REPLACE FUNCTION public.w01_cancel_unpaid_reservation(p_booking_id uuid)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_venue uuid; v_status text; v_changed int := 0;
BEGIN
  SELECT venue_id, status INTO v_venue, v_status FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_booking'); END IF;
  IF v_status IS DISTINCT FROM 'pending' THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_pending'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.venue_id=v_venue AND vr.user_id=auth.uid() AND vr.role IN ('owner','manager')) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authorized');
  END IF;
  IF EXISTS (SELECT 1 FROM public.pos_transactions pt WHERE pt.reference_id=p_booking_id AND pt.settlement_status='settled') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'has_settled_tender');
  END IF;
  UPDATE public.bookings SET status='cancelled' WHERE id=p_booking_id AND status='pending';
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  RETURN jsonb_build_object('ok', v_changed=1, 'reason', CASE WHEN v_changed=1 THEN 'cancelled' ELSE 'write_failed' END);
END; $$;

REVOKE ALL ON FUNCTION public.w01_resolve_checkout(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.w01_resolve_checkout(text, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.w01_cancel_unpaid_reservation(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.w01_cancel_unpaid_reservation(uuid) TO authenticated;

COMMIT;
