-- Shared complete-state snapshot helpers for the owned refund gate. Fixture IDs only.
CREATE OR REPLACE FUNCTION pg_temp.w01_refund_snapshot() RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'tenders', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.id::text), '[]'::jsonb)
                  FROM public.pos_transactions t WHERE t.id IN
                    ('ffffffff-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000002',
                     'ffffffff-0000-0000-0000-000000000003','ffffffff-0000-0000-0000-000000000004')),
    'payments', (SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.id::text), '[]'::jsonb)
                   FROM public.payment_records p WHERE p.id IN
                    ('ffffffff-0000-0000-0000-000000000101','ffffffff-0000-0000-0000-000000000102',
                     'ffffffff-0000-0000-0000-000000000103')),
    'invoices', (SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.id::text), '[]'::jsonb)
                   FROM public.invoices i WHERE i.id IN
                    ('ffffffff-0000-0000-0000-000000000201','ffffffff-0000-0000-0000-000000000202')),
    'attempts', (SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.idempotency_key), '[]'::jsonb)
                   FROM public.doku_refund_attempts a WHERE a.idempotency_key LIKE 'REFUND-ffffffff-%'),
    'refunds', (SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.id::text), '[]'::jsonb)
                  FROM public.refunds r WHERE r.pos_transaction_id IN
                    ('ffffffff-0000-0000-0000-000000000001','ffffffff-0000-0000-0000-000000000002',
                     'ffffffff-0000-0000-0000-000000000003','ffffffff-0000-0000-0000-000000000004'))
  );
$$;

CREATE OR REPLACE FUNCTION pg_temp.w01_refund_assert_unchanged(before jsonb, after jsonb, label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF before IS DISTINCT FROM after THEN
    RAISE EXCEPTION '%: refund fixture state changed', label;
  END IF;
END $$;
