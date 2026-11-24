-- W01 / S3 — atomic, retryable DOKU notification inbox and refund idempotency.
-- Additive + SECURITY DEFINER RPC. Reserved in docs/execution/MIGRATION_REGISTER.md.
-- No destructive change; rollback = drop function/tables (only this migration's objects).
BEGIN;

CREATE TABLE IF NOT EXISTS public.doku_webhook_events (
  request_id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'processed', 'failed')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.doku_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.doku_webhook_events FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.doku_refund_attempts (
  idempotency_key TEXT PRIMARY KEY,
  pos_transaction_id UUID NOT NULL REFERENCES public.pos_transactions(id),
  provider_refund_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'settled', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.doku_refund_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.doku_refund_attempts FROM anon, authenticated;
ALTER TABLE public.doku_refund_attempts ADD COLUMN IF NOT EXISTS provider_result JSONB;

-- Durable intent: persisted BEFORE the external checkout call.
CREATE TABLE IF NOT EXISTS public.payment_intents (
  idempotency_key TEXT PRIMARY KEY,
  reference_type TEXT NOT NULL,
  reference_id UUID NOT NULL,
  user_id UUID NOT NULL,
  venue_id UUID NOT NULL,
  amount NUMERIC NOT NULL,
  invoice_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('intent','provider_created')),
  payment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_intents FROM anon, authenticated;

-- Guard against duplicate success notifications on webhook retry.
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_doku_event
  ON public.notifications ((metadata ->> 'doku_request_id'))
  WHERE metadata ? 'doku_request_id';

CREATE OR REPLACE FUNCTION public.process_doku_notification(
  p_request_id TEXT,
  p_invoice TEXT,
  p_payload JSONB,
  p_payload_hash TEXT,
  p_amount NUMERIC,
  p_currency TEXT,
  p_venue_id UUID DEFAULT NULL,
  p_reference_type TEXT DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.doku_webhook_events%ROWTYPE;
  v_payment public.payment_records%ROWTYPE;
  v_provider TEXT;
  v_next TEXT;
  v_invoice RECORD;
  v_booking RECORD;
  v_pos_id UUID;
  v_n INT;
  v_pos_updated BOOLEAN := false;
BEGIN
  -- 1. Atomic durable claim. Only a true duplicate is acknowledged as duplicate.
  INSERT INTO public.doku_webhook_events
    (request_id, invoice_number, payload_hash, status, attempts)
  VALUES (p_request_id, p_invoice, p_payload_hash, 'processing', 1)
  ON CONFLICT (request_id) DO UPDATE
    SET attempts = public.doku_webhook_events.attempts + 1,
        updated_at = now()
  RETURNING * INTO v_event;

  IF v_event.status = 'processed' THEN
    IF v_event.payload_hash <> p_payload_hash OR v_event.invoice_number <> p_invoice THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'event_conflict');
    END IF;
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'invoice', p_invoice);
  END IF;
  IF v_event.status = 'processing' AND v_event.attempts > 1 THEN
    -- In-flight or failed previous attempt: retryable, never a silent success.
    RETURN jsonb_build_object('ok', false, 'retry', true, 'invoice', p_invoice);
  END IF;

  -- 2. Lock the payment row for the whole transaction.
  SELECT * INTO v_payment FROM public.payment_records
    WHERE doku_invoice_id = p_invoice FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.doku_webhook_events
      SET status = 'failed', last_error = 'unknown_invoice', updated_at = now()
      WHERE request_id = p_request_id;
    RETURN jsonb_build_object('ok', false, 'reason', 'unknown_invoice');
  END IF;

  -- 3. Correlate invoice, amount, currency and tenant/reference.
  IF v_payment.amount IS DISTINCT FROM p_amount
     OR upper(coalesce(p_currency, 'IDR')) <> 'IDR'
     OR (p_venue_id IS NOT NULL AND p_venue_id <> v_payment.venue_id)
     OR (p_reference_type IS NOT NULL AND p_reference_type <> v_payment.reference_type)
     OR (p_reference_id IS NOT NULL AND p_reference_id <> v_payment.reference_id) THEN
    UPDATE public.doku_webhook_events
      SET status = 'failed', last_error = 'correlation_mismatch', updated_at = now()
      WHERE request_id = p_request_id;
    RETURN jsonb_build_object('ok', false, 'reason', 'correlation_mismatch');
  END IF;

  -- 4. Status mapping. Checkout FAILED is ignored; terminal states never regress.
  v_provider := coalesce(p_payload -> 'transaction' ->> 'status', '');
  v_next := CASE v_provider
    WHEN 'SUCCESS' THEN 'paid'
    WHEN 'REFUNDED' THEN 'refunded'
    WHEN 'PENDING' THEN 'pending'
    WHEN 'REDIRECT' THEN 'pending'
    WHEN 'EXPIRED' THEN 'failed'
    WHEN 'TIMEOUT' THEN 'failed'
    WHEN 'FAILED' THEN 'failed'   -- ignored below for Checkout
    ELSE NULL END;
  IF v_provider = 'FAILED' THEN v_next := NULL; END IF;
  -- Explicit allowed transition graph. refunded is terminal; failed->paid allowed on retry.
  IF v_payment.status = 'refunded' THEN v_next := NULL; END IF;
  IF v_payment.status = 'paid' AND v_next IN ('pending', 'failed') THEN v_next := NULL; END IF;
  IF v_next IS NULL OR v_next = v_payment.status THEN
    UPDATE public.doku_webhook_events
      SET status = 'processed', updated_at = now()
      WHERE request_id = p_request_id;
    RETURN jsonb_build_object('ok', true, 'ignored', true, 'invoice', p_invoice);
  END IF;

  -- 5. Apply payment transition.
  UPDATE public.payment_records
     SET status = v_next,
         doku_callback_raw = p_payload,
         paid_at = CASE WHEN v_next = 'paid'
                        THEN coalesce((p_payload -> 'transaction' ->> 'date')::timestamptz, now())
                        ELSE paid_at END
   WHERE id = v_payment.id;

  -- 6. Booking only on verified SUCCESS, never on a backward event.
  IF v_next = 'paid' AND v_payment.reference_type = 'booking' THEN
    SELECT id, status INTO v_booking FROM public.bookings
      WHERE id = v_payment.reference_id FOR UPDATE;
    IF FOUND AND v_booking.status IN ('pending', 'paid') THEN
      UPDATE public.bookings SET status = 'confirmed', updated_at = now()
        WHERE id = v_booking.id;
    END IF;

    -- 7. POS: exactly one invoice→pos_transaction mapping; baseline schema has no
    -- 'pending' POS status, so settlement is tracked in payment_details.doku_status.
    SELECT count(*), min(pos_transaction_id::text)::uuid INTO v_n, v_pos_id
      FROM public.invoices WHERE invoice_number = p_invoice;
    IF v_n = 1 THEN
      UPDATE public.pos_transactions
         SET payment_details = coalesce(payment_details, '{}'::jsonb) || jsonb_build_object(
               'doku_status', v_provider,
               'doku_invoice_id', p_invoice,
               'doku_channel', p_payload -> 'channel' ->> 'id',
               'doku_paid_at', p_payload -> 'transaction' ->> 'date'
             )
       WHERE id = v_pos_id AND status IN ('completed', 'refunded');
      v_pos_updated := FOUND;
    ELSE
      v_pos_updated := false;  -- reported in result; never a silent assumed mapping
    END IF;
  END IF;

  -- 8. One notification per verified event; deduped by metadata key.
  IF v_next = 'paid' THEN
    IF NOT EXISTS (SELECT 1 FROM public.notifications
                   WHERE metadata ->> 'doku_request_id' = p_request_id) THEN
      INSERT INTO public.notifications (user_id, type, title, body, metadata)
      VALUES (v_payment.user_id, 'payment', 'Pembayaran Berhasil',
              'Pembayaran Rp ' || to_char(v_payment.amount, 'FM9999999999990') || ' berhasil.',
              jsonb_build_object('doku_request_id', p_request_id,
                                 'invoice', p_invoice));
    END IF;
  END IF;

  -- 9. Mark complete ONLY after every state transition succeeded.
  UPDATE public.doku_webhook_events
     SET status = 'processed', updated_at = now(), last_error = NULL
   WHERE request_id = p_request_id;

  RETURN jsonb_build_object('ok', true, 'invoice', p_invoice,
                            'status', v_next, 'duplicate', false,
                            'pos_updated', v_pos_updated);
END;
$$;

-- CRITICAL: SECURITY DEFINER functions grant EXECUTE to PUBLIC by default.
-- Revoke PUBLIC explicitly, in the same transaction as CREATE, before any grant.
REVOKE ALL ON FUNCTION public.process_doku_notification(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_doku_notification(TEXT, TEXT, JSONB, TEXT, NUMERIC, TEXT, UUID, TEXT, UUID) TO service_role;
COMMIT;
