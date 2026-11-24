-- Row-CONTENT snapshot for containment zero-write proof. Read-only, exact-run bound.
\echo W01_ROW_SNAPSHOT
SELECT 'bookings ' || coalesce(md5(string_agg(x::text, '|' ORDER BY id::text)), 'EMPTY')
  FROM (SELECT row_to_json(b) x, b.id FROM public.bookings b) s;
SELECT 'tenders ' || coalesce(md5(string_agg(x::text, '|' ORDER BY id::text)), 'EMPTY')
  FROM (SELECT row_to_json(t) x, t.id FROM public.pos_transactions t) s;
SELECT 'payments ' || coalesce(md5(string_agg(x::text, '|' ORDER BY id::text)), 'EMPTY')
  FROM (SELECT row_to_json(p) x, p.id FROM public.payment_records p) s;
SELECT 'invoices ' || coalesce(md5(string_agg(x::text, '|' ORDER BY id::text)), 'EMPTY')
  FROM (SELECT row_to_json(i) x, i.id FROM public.invoices i) s;
SELECT 'shifts ' || coalesce(md5(string_agg(x::text, '|' ORDER BY id::text)), 'EMPTY')
  FROM (SELECT row_to_json(sh) x, sh.id FROM public.shifts sh) s;
SELECT 'attempts ' || coalesce(md5(string_agg(x::text, '|' ORDER BY idempotency_key)), 'EMPTY')
  FROM (SELECT row_to_json(a) x, a.idempotency_key FROM public.doku_refund_attempts a) s;
SELECT 'refunds ' || coalesce(md5(string_agg(x::text, '|' ORDER BY id::text)), 'EMPTY')
  FROM (SELECT row_to_json(r) x, r.id FROM public.refunds r) s;
SELECT 'intents ' || coalesce(md5(string_agg(x::text, '|' ORDER BY idempotency_key)), 'EMPTY')
  FROM (SELECT row_to_json(pi) x, pi.idempotency_key FROM public.payment_intents pi) s;
-- daily_counters (MIG11) is intentionally absent from the owned rehearsal schema; no counter write
-- surface exists in this fixture. If present in another fixture, add its row-content hash here.
