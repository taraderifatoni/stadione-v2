-- Atomic, correlation-checked terminal resolution for uncertain checkout outcomes.
-- Preserves existing payment_details; never cancels a booking that has successful tenders.
BEGIN;

CREATE OR REPLACE FUNCTION public.w01_resolve_checkout(
  p_invoice text, p_booking_id uuid, p_expected_status text
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row public.payment_records%ROWTYPE;
  v_updated int := 0;
  v_book_updated int := 0;
BEGIN
  IF p_invoice IS NULL OR p_booking_id IS NULL OR p_expected_status NOT IN ('paid','failed','refunded') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_arguments');
  END IF;

  SELECT * INTO v_row FROM public.payment_records
   WHERE doku_invoice_id = p_invoice AND reference_id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_matching_correlation');
  END IF;
  IF v_row.status IS DISTINCT FROM p_expected_status THEN
    -- A late callback may already have changed paid/confirmed state: never overwrite or cancel.
    RETURN jsonb_build_object('ok', false, 'reason', 'status_changed', 'current_status', v_row.status);
  END IF;

  UPDATE public.pos_transactions
     SET payment_details = COALESCE(payment_details, '{}'::jsonb) || jsonb_build_object(
           'doku_status', 'RESOLVED', 'resolved_status', p_expected_status,
           'invoice', p_invoice, 'reference_id', p_booking_id::text)
   WHERE reference_id = p_booking_id::text AND payment_method = 'doku';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'record_write_failed');
  END IF;

  IF p_expected_status = 'failed' THEN
    UPDATE public.bookings SET status = 'cancelled'
     WHERE id = p_booking_id AND status = 'pending'
       AND NOT EXISTS (SELECT 1 FROM public.pos_transactions pt
                        WHERE pt.reference_id = p_booking_id::text
                          AND pt.settlement_status = 'settled');
    GET DIAGNOSTICS v_book_updated = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object('ok', true, 'invoice', p_invoice,
    'reference_id', p_booking_id::text, 'status', p_expected_status,
    'booking_updated', v_book_updated);
END; $$;

REVOKE ALL ON FUNCTION public.w01_resolve_checkout(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.w01_resolve_checkout(text, uuid, text) TO service_role;

COMMIT;

-- Operation-scoped compensation: only this unpaid reservation, only venue owner/manager.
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
  IF EXISTS (SELECT 1 FROM public.pos_transactions pt WHERE pt.reference_id=p_booking_id::text AND pt.settlement_status='settled') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'has_settled_tender');
  END IF;
  UPDATE public.bookings SET status='cancelled' WHERE id=p_booking_id AND status='pending';
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  RETURN jsonb_build_object('ok', v_changed=1, 'reason', CASE WHEN v_changed=1 THEN 'cancelled' ELSE 'write_failed' END);
END; $$;
REVOKE ALL ON FUNCTION public.w01_cancel_unpaid_reservation(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.w01_cancel_unpaid_reservation(uuid) TO authenticated;
