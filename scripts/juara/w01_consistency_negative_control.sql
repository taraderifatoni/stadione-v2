-- Mutation-negative control: intentionally alter an unrelated tender and prove the
-- assertion logic detects it (this script MUST fail with `mutation_detected`).
\set VERBOSITY verbose
BEGIN;
CREATE TEMP TABLE snap AS SELECT id, payment_details FROM public.pos_transactions
 WHERE id='00000000-0000-0000-0000-000000000502';
UPDATE public.pos_transactions SET payment_details='{"unrelated":"row","doku_status":"MUTATED"}'::jsonb
 WHERE id='00000000-0000-0000-0000-000000000502';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM snap b JOIN public.pos_transactions a USING (id)
             WHERE a.id='00000000-0000-0000-0000-000000000502'
               AND a.payment_details IS DISTINCT FROM b.payment_details) THEN
    RAISE EXCEPTION 'mutation_detected';
  END IF;
  RAISE EXCEPTION 'negative_control_broken: mutation not detected';
END $$;
ROLLBACK;
