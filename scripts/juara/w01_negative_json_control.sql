-- NEGATIVE CONTROL (JSON): deliberately mutate an unrelated tender's payment_details.
-- This proof MUST fail with `json_mutation_detected`; a pass would mean the helper is broken.
CREATE TEMP TABLE snap_state AS SELECT pg_temp.w01_snapshot() AS s;
DO $$
BEGIN
  IF pg_temp.w01_snapshot() IS NOT DISTINCT FROM (SELECT s FROM snap_state) THEN
    RAISE EXCEPTION 'negative_control_broken: no baseline'; END IF;
  UPDATE public.pos_transactions
     SET payment_details='{"unrelated":"row","doku_status":"MUTATED"}'::jsonb
   WHERE id='00000000-0000-0000-0000-000000000502';
  PERFORM pg_temp.w01_assert_unchanged((SELECT s FROM snap_state), pg_temp.w01_snapshot(), 'json_mutation_detected');
  RAISE EXCEPTION 'negative_control_broken: JSON mutation not detected';
END $$;
ROLLBACK;
