-- Payment follow-ups (24 Des 2026). BELUM diterapkan ke produksi.
-- 1. bookings.cancelled_reason: tells an automatic release of an unpaid hold ('unpaid_timeout') apart from a
--    buyer cancellation or a failed payment. Only 'unpaid_timeout' bookings may be revived when the payment
--    arrives late.
-- 2. payment_issues: money that arrived but could not be applied (slot taken meanwhile, booking cancelled by
--    the buyer). Venue owners/managers see them; also pushed as in-app notifications by the server.

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS cancelled_reason text;

CREATE TABLE IF NOT EXISTS public.payment_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid REFERENCES public.payment_records(id),
  venue_id uuid REFERENCES public.venues(id),
  reference_type text NOT NULL,
  reference_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('paid_slot_taken', 'paid_booking_cancelled', 'paid_confirm_failed')),
  detail text,
  created_at timestamptz DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_issues_open
  ON public.payment_issues(reference_type, reference_id, kind) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_payment_issues_venue ON public.payment_issues(venue_id) WHERE resolved_at IS NULL;

ALTER TABLE public.payment_issues ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Venue owners and managers read payment issues" ON public.payment_issues
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.venue_roles vr
    WHERE vr.venue_id = payment_issues.venue_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager')
  ));
CREATE POLICY "Venue owners and managers resolve payment issues" ON public.payment_issues
  FOR UPDATE USING (EXISTS (
    SELECT 1 FROM public.venue_roles vr
    WHERE vr.venue_id = payment_issues.venue_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager')
  ));
-- Inserts come only from the server (service role).

-- Every DOKU notification that reaches the callback (accepted or rejected): when, which invoice, outcome, reason.
-- No bodies, signatures or secrets are stored. Server-only (RLS on, no policies).
CREATE TABLE IF NOT EXISTS public.payment_callback_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz DEFAULT now(),
  path text,
  format text,
  http_status integer,
  outcome text,
  reason text,
  invoice text
);
CREATE INDEX IF NOT EXISTS idx_payment_callback_log_created ON public.payment_callback_log(created_at DESC);
ALTER TABLE public.payment_callback_log ENABLE ROW LEVEL SECURITY;
