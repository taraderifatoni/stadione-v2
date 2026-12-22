-- Raport akademi asli: hanya staf venue yang menulis, orang tua membaca yang sudah terbit.
-- JANGAN dijalankan di produksi tanpa persetujuan Owner (diketik). Bergantung pada 20261222000001.

-- Sebelumnya: report_cards "FOR ALL USING (true)" (siapa saja bisa menulis) dan
-- raport terbit terbaca publik. Presensi juga terbuka untuk semua penulisan.
DROP POLICY IF EXISTS "Coaches manage raports" ON public.report_cards;
DROP POLICY IF EXISTS "Anyone view published raports" ON public.report_cards;

DROP POLICY IF EXISTS "Parents view published report cards" ON public.report_cards;
CREATE POLICY "Parents view published report cards" ON public.report_cards FOR SELECT USING (
  status = 'published' AND EXISTS (
    SELECT 1 FROM public.student_parents sp WHERE sp.student_id = report_cards.student_id AND sp.parent_user_id = auth.uid())
);
DROP POLICY IF EXISTS "Venue staff view report cards" ON public.report_cards;
CREATE POLICY "Venue staff view report cards" ON public.report_cards FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.students s JOIN public.academies a ON a.id = s.academy_id
          JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
          WHERE s.id = report_cards.student_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'coach', 'platform_admin'))
);
-- Penulisan lewat API server (service role) saja.

CREATE UNIQUE INDEX IF NOT EXISTS uq_report_cards_student_period ON public.report_cards(student_id, period);

DROP POLICY IF EXISTS "Anyone view attendance" ON public.attendances;
DROP POLICY IF EXISTS "Staff record attendance" ON public.attendances;
DROP POLICY IF EXISTS "Parents view own attendance" ON public.attendances;
CREATE POLICY "Parents view own attendance" ON public.attendances FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.student_parents sp WHERE sp.student_id = attendances.student_id AND sp.parent_user_id = auth.uid())
);
DROP POLICY IF EXISTS "Venue staff view attendance" ON public.attendances;
CREATE POLICY "Venue staff view attendance" ON public.attendances FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.students s JOIN public.academies a ON a.id = s.academy_id
          JOIN public.venue_roles vr ON vr.venue_id = a.venue_id
          WHERE s.id = attendances.student_id AND vr.user_id = auth.uid() AND vr.role IN ('owner', 'manager', 'staff', 'coach', 'platform_admin'))
);
