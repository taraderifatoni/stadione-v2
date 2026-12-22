-- HOTFIX privasi Akademi (berdiri sendiri, tidak bergantung fitur lain).
-- Sebelumnya: students/enrollments/attendances/report_cards bisa dibaca siapa saja
-- (SELECT USING (true)), dan attendances + report_cards bisa DITULIS siapa saja (FOR ALL USING (true)).
-- Sesudah: hanya orang tua (lewat student_parents) dan staf venue terkait yang bisa membaca;
-- tidak ada policy tulis untuk klien. Penulisan lewat API server (service role) atau SQL admin.
-- Cadangkan database sebelum menjalankan. Aman dijalankan ulang.

-- students
DROP POLICY IF EXISTS "Staff view students" ON public.students;
DROP POLICY IF EXISTS "Parents view own students" ON public.students;
DROP POLICY IF EXISTS "Venue staff view students" ON public.students;
CREATE POLICY "Parents view own students" ON public.students FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = students.id AND sp.parent_user_id = auth.uid())
);
CREATE POLICY "Venue staff view students" ON public.students FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.user_id = auth.uid() AND vr.role = 'platform_admin')
  OR EXISTS (SELECT 1 FROM public.academies a JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
             WHERE a.id = students.academy_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'staff', 'coach'))
);

-- enrollments
DROP POLICY IF EXISTS "Admins view enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Parents view own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Venue staff view enrollments" ON public.enrollments;
CREATE POLICY "Parents view own enrollments" ON public.enrollments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = enrollments.student_id AND sp.parent_user_id = auth.uid())
);
CREATE POLICY "Venue staff view enrollments" ON public.enrollments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.user_id = auth.uid() AND vr.role = 'platform_admin')
  OR EXISTS (SELECT 1 FROM public.students s JOIN public.academies a ON a.id = s.academy_id JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
             WHERE s.id = enrollments.student_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'staff', 'coach'))
);

-- attendances
DROP POLICY IF EXISTS "Anyone view attendance" ON public.attendances;
DROP POLICY IF EXISTS "Staff record attendance" ON public.attendances;
DROP POLICY IF EXISTS "Parents view own attendance" ON public.attendances;
DROP POLICY IF EXISTS "Venue staff view attendance" ON public.attendances;
CREATE POLICY "Parents view own attendance" ON public.attendances FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = attendances.student_id AND sp.parent_user_id = auth.uid())
);
CREATE POLICY "Venue staff view attendance" ON public.attendances FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.user_id = auth.uid() AND vr.role = 'platform_admin')
  OR EXISTS (SELECT 1 FROM public.students s JOIN public.academies a ON a.id = s.academy_id JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
             WHERE s.id = attendances.student_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'staff', 'coach'))
);

-- report_cards
DROP POLICY IF EXISTS "Coaches manage raports" ON public.report_cards;
DROP POLICY IF EXISTS "Anyone view published raports" ON public.report_cards;
DROP POLICY IF EXISTS "Parents view published report cards" ON public.report_cards;
DROP POLICY IF EXISTS "Venue staff view report cards" ON public.report_cards;
CREATE POLICY "Parents view published report cards" ON public.report_cards FOR SELECT USING (
  status = 'published' AND EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = report_cards.student_id AND sp.parent_user_id = auth.uid())
);
CREATE POLICY "Venue staff view report cards" ON public.report_cards FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.venue_roles vr WHERE vr.user_id = auth.uid() AND vr.role = 'platform_admin')
  OR EXISTS (SELECT 1 FROM public.students s JOIN public.academies a ON a.id = s.academy_id JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
             WHERE s.id = report_cards.student_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'coach'))
);
