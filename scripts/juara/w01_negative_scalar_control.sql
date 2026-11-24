-- NEGATIVE CONTROL (NON-JSON): deliberately change booking.status and tender.amount,
-- fields not covered by the earlier id/status/payment_details-only comparison.
-- This proof MUST fail with `scalar_mutation_detected`.
CREATE TEMP TABLE snap_state AS SELECT pg_temp.w01_snapshot() AS s;
DO $$
BEGIN
  IF pg_temp.w01_snapshot() IS NOT DISTINCT FROM (SELECT s FROM snap_state) THEN
    RAISE EXCEPTION 'negative_control_broken: no baseline'; END IF;
  UPDATE public.bookings SET status='cancelled' WHERE id='00000000-0000-0000-0000-000000000401';
  UPDATE public.pos_transactions SET amount=99999 WHERE id='00000000-0000-0000-0000-000000000502';
  PERFORM pg_temp.w01_assert_unchanged((SELECT s FROM snap_state), pg_temp.w01_snapshot(), 'scalar_mutation_detected');
  RAISE EXCEPTION 'negative_control_broken: non-JSON mutation not detected';
END $$;
ROLLBACK;
