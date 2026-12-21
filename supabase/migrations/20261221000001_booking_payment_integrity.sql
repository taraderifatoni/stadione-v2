-- Booking + DOKU payment integrity (Dec 2026)
-- 1. Prevent double booking of the same physical slot at overlapping times.
-- 2. One payment record per DOKU invoice.
-- NOTE: the exclusion constraint fails if overlapping active bookings already
-- exist. Check first:
--   SELECT a.id, b.id FROM bookings a JOIN bookings b ON a.id < b.id
--   AND a.court_slot_id = b.court_slot_id AND a.booking_date = b.booking_date
--   AND a.start_time < b.end_time AND b.start_time < a.end_time
--   WHERE a.status IN ('pending','paid','confirmed','ongoing')
--   AND b.status IN ('pending','paid','confirmed','ongoing');

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (
    court_slot_id WITH =,
    tsrange(booking_date + start_time, booking_date + end_time) WITH &&
  ) WHERE (status IN ('pending', 'paid', 'confirmed', 'ongoing'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_records_doku_invoice
  ON public.payment_records(doku_invoice_id) WHERE doku_invoice_id IS NOT NULL;

-- Callback maps DOKU EXPIRED -> 'expired'; the original CHECK did not allow it.
ALTER TABLE public.payment_records DROP CONSTRAINT IF EXISTS payment_records_status_check;
ALTER TABLE public.payment_records
  ADD CONSTRAINT payment_records_status_check
  CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'refunded'));
