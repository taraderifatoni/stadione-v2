-- W01: atomic claim GENERATION/TOKEN fencing. The durable provider Request-Id stays stable
-- for external idempotency; a rotating claim token excludes stale writers after lease expiry.
BEGIN;

ALTER TABLE public.payment_intents
  ADD COLUMN IF NOT EXISTS claim_generation INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claim_token TEXT;

CREATE OR REPLACE FUNCTION public.claim_payment_intent(p_key TEXT, p_lease_seconds INT DEFAULT 60)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.payment_intents%ROWTYPE; v_token TEXT;
BEGIN
  SELECT * INTO v_row FROM public.payment_intents WHERE idempotency_key=p_key FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_intent'); END IF;
  IF v_row.status = 'provider_created' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_created',
      'payment_url', v_row.payment_url, 'invoice', v_row.invoice_number,
      'doku_request_id', v_row.doku_request_id);
  END IF;
  IF v_row.status = 'claiming'
     AND v_row.updated_at > now() - (p_lease_seconds || ' seconds')::interval THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'lease_held');
  END IF;
  -- Every acquisition (first or post-expiry) rotates the token and increments generation.
  v_token := 'CLM-' || encode(gen_random_bytes(12), 'hex');
  UPDATE public.payment_intents
     SET status='claiming', updated_at=now(),
         claim_generation = claim_generation + 1,
         claim_token = v_token,
         doku_request_id = coalesce(doku_request_id,
           'DOI-' || md5(idempotency_key || '-' || invoice_number))
   WHERE idempotency_key=p_key;
  RETURN jsonb_build_object('ok', true, 'invoice', v_row.invoice_number,
    'doku_request_id', coalesce(v_row.doku_request_id,
      'DOI-' || md5(p_key || '-' || v_row.invoice_number)),
    'claim_token', v_token,
    'claim_generation', v_row.claim_generation + 1);
END; $$;

CREATE OR REPLACE FUNCTION public.complete_checkout_intent(
  p_key TEXT, p_token TEXT, p_invoice TEXT, p_url TEXT
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_row public.payment_intents%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.payment_intents WHERE idempotency_key=p_key FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_intent'); END IF;
  IF p_token IS NULL OR p_token = '' OR p_token IS DISTINCT FROM v_row.claim_token THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'stale_token');
  END IF;
  IF v_row.status <> 'claiming' OR v_row.invoice_number IS DISTINCT FROM p_invoice THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'ineligible_state');
  END IF;
  UPDATE public.payment_intents
     SET status='provider_created', payment_url=p_url, updated_at=now()
   WHERE idempotency_key=p_key AND claim_token=p_token AND status='claiming';
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'fenced'); END IF;
  RETURN jsonb_build_object('ok', true, 'invoice', p_invoice, 'payment_url', p_url,
    'claim_generation', v_row.claim_generation);
END; $$;

REVOKE ALL ON FUNCTION public.claim_payment_intent(TEXT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_checkout_intent(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_payment_intent(TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_checkout_intent(TEXT, TEXT, TEXT, TEXT) TO service_role;
COMMIT;
