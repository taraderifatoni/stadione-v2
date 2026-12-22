-- Akademi: pendaftaran anak + pembayaran DOKU, dan penutupan kebocoran data anak.
-- JANGAN dijalankan di produksi tanpa persetujuan Owner (diketik). Cadangkan dulu.

-- 1) Kolom jenis kelamin anak
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_gender_check;
ALTER TABLE public.students ADD CONSTRAINT students_gender_check CHECK (gender IS NULL OR gender IN ('male', 'female'));

-- 2) Data anak tidak boleh terbaca publik (sebelumnya SELECT USING (true))
DROP POLICY IF EXISTS "Staff view students" ON public.students;
DROP POLICY IF EXISTS "Parents view own students" ON public.students;
CREATE POLICY "Parents view own students" ON public.students FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = students.id AND sp.parent_user_id = auth.uid())
);
DROP POLICY IF EXISTS "Venue staff view students" ON public.students;
CREATE POLICY "Venue staff view students" ON public.students FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.academies a JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
          WHERE a.id = students.academy_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'staff', 'coach', 'platform_admin'))
);

-- 3) Pendaftaran (enrollments) hanya terlihat oleh orang tua dan staf venue
DROP POLICY IF EXISTS "Admins view enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Parents view own enrollments" ON public.enrollments;
CREATE POLICY "Parents view own enrollments" ON public.enrollments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = enrollments.student_id AND sp.parent_user_id = auth.uid())
);
DROP POLICY IF EXISTS "Venue staff view enrollments" ON public.enrollments;
CREATE POLICY "Venue staff view enrollments" ON public.enrollments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.students s JOIN public.academies a ON a.id = s.academy_id
          JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
          WHERE s.id = enrollments.student_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'staff', 'coach', 'platform_admin'))
);

-- 4) Satu anak hanya boleh satu pendaftaran aktif per program
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollments_student_program_open
  ON public.enrollments(student_id, program_id) WHERE status IN ('unpaid', 'paid', 'active');

-- Penulisan (insert) dilakukan lewat API server (service role); tidak ada policy tulis untuk klien.
