-- NEGATIVE CONTROL (DELETE): deliberately delete a snapshotted booking row.
-- INNER JOIN snapshots could miss this; the shared ordered array snapshot must catch it.
-- This proof MUST fail with `deletion_detected`.
CREATE TEMP TABLE snap_state AS SELECT pg_temp.w01_snapshot() AS s;
DO $$
BEGIN
  IF pg_temp.w01_snapshot() IS NOT DISTINCT FROM (SELECT s FROM snap_state) THEN
    RAISE EXCEPTION 'negative_control_broken: no baseline'; END IF;
  DELETE FROM public.bookings WHERE id='00000000-0000-0000-0000-000000000401';
  PERFORM pg_temp.w01_assert_unchanged((SELECT s FROM snap_state), pg_temp.w01_snapshot(), 'deletion_detected');
  RAISE EXCEPTION 'negative_control_broken: deletion not detected';
END $$;
ROLLBACK;
