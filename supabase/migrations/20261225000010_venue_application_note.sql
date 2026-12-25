-- Alasan penolakan pendaftaran venue (kunci dari REJECT_REASONS) agar pendaftar tahu langkah berikutnya.
ALTER TABLE public.venue_applications ADD COLUMN IF NOT EXISTS decision_note text;
