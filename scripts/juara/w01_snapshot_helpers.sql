-- Shared complete-state snapshot helpers for W01 resolver invariant proofs.
-- Concatenated by w01_run_invariant_receipt.sh into every proof; scoped to owned QA fixture IDs.
CREATE OR REPLACE FUNCTION pg_temp.w01_snapshot() RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'bookings', (SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.id::text), '[]'::jsonb)
                   FROM public.bookings b WHERE b.id IN
                     ('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000402')),
    'payments', (SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.id::text), '[]'::jsonb)
                   FROM public.payment_records p WHERE p.id='00000000-0000-0000-0000-000000000601'),
    'invoices', (SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.id::text), '[]'::jsonb)
                   FROM public.invoices i WHERE i.id IN
                     ('00000000-0000-0000-0000-000000000701','00000000-0000-0000-0000-000000000702',
                      '00000000-0000-0000-0000-000000000703','00000000-0000-0000-0000-000000000704')),
    'tenders', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.id::text), '[]'::jsonb)
                  FROM public.pos_transactions t WHERE t.id IN
                    ('00000000-0000-0000-0000-000000000501','00000000-0000-0000-0000-000000000502'))
  );
$$;

CREATE OR REPLACE FUNCTION pg_temp.w01_assert_unchanged(before jsonb, after jsonb, label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF before IS DISTINCT FROM after THEN
    RAISE EXCEPTION '%: complete fixture state changed', label;
  END IF;
END $$;
