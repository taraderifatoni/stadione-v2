-- W01 checkout/reservation invariant: at most ONE pending booking per slot+date.
-- Non-destructive preflight: refuses to install if conflicting pending rows already exist.
BEGIN;

DO $$
DECLARE conflicts bigint;
BEGIN
  SELECT count(*) INTO conflicts FROM (
    SELECT court_slot_id, booking_date
    FROM public.bookings
    WHERE status IN ('pending','confirmed') AND court_slot_id IS NOT NULL AND booking_date IS NOT NULL
    GROUP BY court_slot_id, booking_date
    HAVING count(*) > 1
  ) d;
  IF conflicts > 0 THEN
    RAISE EXCEPTION 'RESERVATION_INVARIANT_CONFLICT: % slot/date groups have multiple active bookings; resolve before migration', conflicts;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_booking_slot_date
  ON public.bookings(court_slot_id, booking_date) WHERE status IN ('pending','confirmed');

COMMIT;
