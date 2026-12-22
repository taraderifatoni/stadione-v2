-- Akademi: pendaftaran anak + pembayaran DOKU.
-- Kebijakan baca (RLS) students/enrollments diatur migrasi 20261222000000_academy_privacy_lockdown.sql
-- (harus dijalankan lebih dulu). Penulisan lewat API server (service role); tidak ada policy tulis klien.
-- JANGAN dijalankan di produksi tanpa persetujuan Owner (diketik). Cadangkan dulu.

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_gender_check;
ALTER TABLE public.students ADD CONSTRAINT students_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female'));

-- Satu anak hanya boleh satu pendaftaran aktif per program
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollments_student_program_open
  ON public.enrollments(student_id, program_id) WHERE status IN ('unpaid', 'paid', 'active');
