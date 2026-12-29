-- Pembayaran pendaftaran akademi yang masuk saat kuota penuh dicatat sebagai payment_issues (daftar "perlu refund").
-- Tambahan saja: memperluas daftar jenis yang diizinkan.
DO $$
DECLARE c text;
BEGIN
  SELECT conname INTO c FROM pg_constraint
   WHERE conrelid = 'public.payment_issues'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%paid_slot_taken%';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE public.payment_issues DROP CONSTRAINT %I', c); END IF;
  ALTER TABLE public.payment_issues ADD CONSTRAINT payment_issues_kind_check
    CHECK (kind IN ('paid_slot_taken', 'paid_booking_cancelled', 'paid_confirm_failed', 'paid_enrollment_full'));
END $$;
