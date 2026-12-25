-- Rekening pencairan mitra (venue dan vendor Merch). Nomor disimpan terenkripsi; hanya service role yang bisa membaca barisnya.
-- RLS aktif TANPA policy: semua akses lewat /api/partner/payout yang memeriksa peran. Transfer tetap manual.
CREATE TABLE IF NOT EXISTS public.partner_payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('venue','vendor')),
  ref_id uuid NOT NULL,
  bank_code text NOT NULL,
  bank_name text NOT NULL,
  -- Terenkripsi di aplikasi (AES-256-GCM, kunci PAYOUT_ENCRYPTION_KEY); isinya bukan angka polos.
  account_number text NOT NULL CHECK (char_length(account_number) BETWEEN 6 AND 400),
  account_holder text NOT NULL CHECK (char_length(account_holder) BETWEEN 2 AND 80),
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, ref_id)
);
-- Catatan perubahan. Hanya menyimpan nomor yang disamarkan, tidak pernah nomor lengkap.
CREATE TABLE IF NOT EXISTS public.partner_payout_audit (
  id bigserial PRIMARY KEY,
  kind text NOT NULL,
  ref_id uuid NOT NULL,
  actor_id uuid,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_partner_payout_audit_ref ON public.partner_payout_audit(kind, ref_id, created_at DESC);
ALTER TABLE public.partner_payout_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_payout_audit ENABLE ROW LEVEL SECURITY;
