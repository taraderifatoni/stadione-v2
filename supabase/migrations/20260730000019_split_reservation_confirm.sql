-- Conditional, authorized pending->confirmed transition for a split reservation.
BEGIN;

CREATE OR REPLACE FUNCTION public.w01_confirm_split_reservation(p_booking_id uuid)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_venue uuid; v_status text; v_changed int := 0;
BEGIN
  SELECT venue_id, status INTO v_venue, v_status FROM public.bookings WHERE id=p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_booking'); END IF;
  IF v_status IS DISTINCT FROM 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_pending', 'current_status', v_status);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.venue_roles vr
                  WHERE vr.venue_id=v_venue AND vr.user_id=auth.uid()
                    AND vr.role IN ('owner','manager')) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authorized');
  END IF;
  UPDATE public.bookings SET status='confirmed'
   WHERE id=p_booking_id AND status='pending';
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  IF v_changed <> 1 THEN RAISE EXCEPTION 'split_confirm_row_count %', v_changed; END IF;
  RETURN jsonb_build_object('ok', true, 'reason', 'confirmed', 'booking_id', p_booking_id::text);
END; $$;

REVOKE ALL ON FUNCTION public.w01_confirm_split_reservation(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.w01_confirm_split_reservation(uuid) TO authenticated;

COMMIT;
