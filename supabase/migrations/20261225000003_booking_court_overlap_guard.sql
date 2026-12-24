-- Production stores one court_slots row per hour per lane (split_index), so the per-court_slot_id exclusion
-- constraint cannot stop two overlapping bookings that point at different rows of the same court.
-- This trigger enforces "no overlapping active booking on the same lane of a court" for new data (>= 2026-12-21),
-- serialised per court with an advisory lock. Raises 23P01, same as bookings_no_overlap.
CREATE OR REPLACE FUNCTION public.bookings_court_overlap_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_court uuid;
  v_lane integer;
BEGIN
  IF NEW.status NOT IN ('pending','paid','confirmed','ongoing') OR NEW.booking_date < DATE '2026-12-21' THEN
    RETURN NEW;
  END IF;
  SELECT cs.court_id, COALESCE(cs.split_index, 0) INTO v_court, v_lane FROM public.court_slots cs WHERE cs.id = NEW.court_slot_id;
  IF v_court IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(v_court::text));
  IF EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.court_slots cs ON cs.id = b.court_slot_id
    WHERE cs.court_id = v_court AND COALESCE(cs.split_index, 0) = v_lane
      AND b.booking_date = NEW.booking_date AND b.id <> NEW.id
      AND b.status IN ('pending','paid','confirmed','ongoing')
      AND b.start_time < NEW.end_time AND NEW.start_time < b.end_time
  ) THEN
    RAISE EXCEPTION 'court already booked for this time' USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS bookings_court_overlap_guard ON public.bookings;
CREATE TRIGGER bookings_court_overlap_guard
  BEFORE INSERT OR UPDATE OF status, court_slot_id, booking_date, start_time, end_time ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.bookings_court_overlap_guard();
