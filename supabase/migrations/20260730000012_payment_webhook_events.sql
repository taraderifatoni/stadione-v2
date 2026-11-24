-- W01 / S3 — persisted DOKU event dedupe and replay protection.
-- Non-destructive, additive. Migration ID reserved in docs/execution/MIGRATION_REGISTER.md.
CREATE TABLE IF NOT EXISTS public.doku_webhook_events (
  request_id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.doku_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.doku_webhook_events FROM anon, authenticated;
