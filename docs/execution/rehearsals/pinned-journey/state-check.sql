\echo W01_INTEGRATED_STATE
SELECT 'bookings='||count(*) FROM public.bookings;
SELECT 'tenders='||count(*)||' settled='||count(*) FILTER (WHERE settlement_status='settled')||' refunded='||count(*) FILTER (WHERE status='refunded') FROM public.pos_transactions;
SELECT 'payments='||count(*)||' paid='||count(*) FILTER (WHERE status='paid')||' refunded='||count(*) FILTER (WHERE status='refunded') FROM public.payment_records;
SELECT 'attempts='||count(*)||' settled='||count(*) FILTER (WHERE status='settled') FROM public.doku_refund_attempts;
SELECT 'refunds='||count(*) FROM public.refunds;
SELECT 'clubs='||count(*)||' members='||(SELECT count(*) FROM public.juara_club_members) FROM public.juara_clubs;
SELECT 'revision='||vision_revision||' finance_set='||(vision_finance_enc IS NOT null)::text FROM public.juara_clubs WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SELECT 'ledger_submits='||count(*) FILTER (WHERE event='refund_submit')||' lookups='||count(*) FILTER (WHERE event='refund_lookup') FROM (SELECT ''::text event) x WHERE false;
