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

-- Reservasi kursi yang atomik: kunci baris program, hitung kursi terpakai, lalu buat/segarkan pendaftaran.
-- Kursi terpakai = pendaftaran paid/active + unpaid yang dibuat < 2 jam lalu (tahan pembayaran DOKU 60 menit).
-- Hanya service_role (API server) yang boleh memanggil.
CREATE OR REPLACE FUNCTION public.academy_reserve_seat(p_student uuid, p_program uuid, p_free boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_max int; v_taken int; v_id uuid; v_status text;
BEGIN
  SELECT max_students INTO v_max FROM public.programs WHERE id = p_program AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'program_unavailable'; END IF;

  SELECT id, status INTO v_id, v_status FROM public.enrollments
    WHERE student_id = p_student AND program_id = p_program AND status IN ('unpaid', 'paid', 'active') LIMIT 1;
  IF v_id IS NOT NULL AND v_status <> 'unpaid' THEN RAISE EXCEPTION 'already_enrolled'; END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_taken FROM public.enrollments
      WHERE program_id = p_program AND id IS DISTINCT FROM v_id
        AND (status IN ('paid', 'active') OR (status = 'unpaid' AND created_at > now() - interval '2 hours'));
    IF v_taken >= v_max THEN RAISE EXCEPTION 'program_full'; END IF;
  END IF;

  IF v_id IS NOT NULL THEN
    UPDATE public.enrollments SET created_at = now() WHERE id = v_id;
    RETURN v_id;
  END IF;
  INSERT INTO public.enrollments (student_id, program_id, status, payment_status)
    VALUES (p_student, p_program, CASE WHEN p_free THEN 'active' ELSE 'unpaid' END, CASE WHEN p_free THEN 'paid' ELSE 'unpaid' END)
    RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.academy_reserve_seat(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.academy_reserve_seat(uuid, uuid, boolean) TO service_role;
