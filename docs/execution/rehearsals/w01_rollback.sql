\set ON_ERROR_STOP on
DROP FUNCTION IF EXISTS public.finalize_doku_refund(TEXT);
DROP FUNCTION IF EXISTS public.process_doku_notification(TEXT,TEXT,JSONB,TEXT,NUMERIC,TEXT,UUID,TEXT,UUID);
DROP TABLE IF EXISTS public.doku_webhook_events;
DROP TABLE IF EXISTS public.doku_refund_attempts;
DROP INDEX IF EXISTS public.idx_notifications_doku_event;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='payment_records' AND table_schema='public') THEN RAISE EXCEPTION 'baseline payment_records lost'; END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='pos_transactions' AND table_schema='public') THEN RAISE EXCEPTION 'baseline pos_transactions lost'; END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='invoices' AND table_schema='public') THEN RAISE EXCEPTION 'baseline invoices lost'; END IF;
END $$;
SELECT 'ROLLBACK_COMPATIBLE' AS result;
