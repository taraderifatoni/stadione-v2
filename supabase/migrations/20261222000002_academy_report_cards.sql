-- Raport akademi asli. Kebijakan baca (RLS) untuk report_cards/attendances sudah diatur
-- migrasi 20261222000000_academy_privacy_lockdown.sql (harus dijalankan lebih dulu).
-- Penulisan lewat API server (service role) saja.
-- JANGAN dijalankan di produksi tanpa persetujuan Owner (diketik).

CREATE UNIQUE INDEX IF NOT EXISTS uq_report_cards_student_period ON public.report_cards(student_id, period);
