-- Owned DB state snapshot for app-rollback compatibility. Read-only, exact-run bound.
\echo W01_ROLLBACK_SNAPSHOT
SELECT 'bookings=' || count(*) FROM public.bookings;
SELECT 'tenders=' || count(*) || ' settled=' || count(*) FILTER (WHERE settlement_status='settled')
       || ' refunded=' || count(*) FILTER (WHERE status='refunded') FROM public.pos_transactions;
SELECT 'payments=' || count(*) || ' paid=' || count(*) FILTER (WHERE status='paid')
       || ' refunded=' || count(*) FILTER (WHERE status='refunded') FROM public.payment_records;
SELECT 'invoices=' || count(*) FROM public.invoices;
SELECT 'intents=' || count(*) FROM public.payment_intents;
SELECT 'attempts=' || count(*) || ' settled=' || count(*) FILTER (WHERE status='settled') FROM public.doku_refund_attempts;
SELECT 'refunds=' || count(*) FROM public.refunds;
SELECT 'paid_invoice_state=' || doku_invoice_id || ' payment=' || status FROM public.payment_records
 WHERE doku_invoice_id LIKE 'INV-%' ORDER BY created_at DESC LIMIT 1;
