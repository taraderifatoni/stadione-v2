-- Pendaftaran berbayar akademi (JFM): kuota, lokasi, syarat pembatalan yang disetujui pembayar, kontak, bayar telat.
-- Tambahan saja, aman dijalankan ulang. Pembayaran online TETAP MATI sampai academies.interest_only diubah ke false
-- (saklar terpisah, lihat bagian akhir; jangan dijalankan di rilis pertama).
ALTER TABLE public.programs ADD COLUMN IF NOT EXISTS location_text text;
ALTER TABLE public.programs ADD COLUMN IF NOT EXISTS terms_version text;      -- kunci teks syarat di src/lib/academy-terms.ts
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS terms_version text;
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS contact_phone text;  -- WhatsApp untuk kabar lapangan
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS review_note text;    -- mis. bayar masuk saat kuota penuh: perlu refund manual

-- Jumlah tempat yang terpakai: lunas/aktif + tahanan bayar yang belum kedaluwarsa (2 jam), sama dengan academy_reserve_seat.
CREATE OR REPLACE FUNCTION public.academy_seats_taken(p_program uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.enrollments
  WHERE program_id = p_program
    AND (status IN ('paid', 'active') OR (status = 'unpaid' AND created_at > now() - interval '2 hours'));
$$;
REVOKE ALL ON FUNCTION public.academy_seats_taken(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.academy_seats_taken(uuid) TO service_role;

-- Dipanggil saat pembayaran pendaftaran masuk. Bila tahanan sudah kedaluwarsa dan kuota sudah diambil orang lain,
-- pendaftaran tidak diaktifkan (status dropped, payment_status paid) dan diberi catatan agar admin me-refund penuh.
CREATE OR REPLACE FUNCTION public.academy_confirm_paid(p_enrollment uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_prog uuid; v_status text; v_max int; v_taken int;
BEGIN
  SELECT program_id, status INTO v_prog, v_status FROM public.enrollments WHERE id = p_enrollment FOR UPDATE;
  IF NOT FOUND THEN RETURN 'missing'; END IF;
  IF v_status IN ('active', 'paid', 'completed') THEN RETURN 'already'; END IF;
  SELECT max_students INTO v_max FROM public.programs WHERE id = v_prog FOR UPDATE;
  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_taken FROM public.enrollments
      WHERE program_id = v_prog AND id <> p_enrollment
        AND (status IN ('paid', 'active') OR (status = 'unpaid' AND created_at > now() - interval '2 hours'));
    IF v_taken >= v_max THEN
      UPDATE public.enrollments SET status = 'dropped', payment_status = 'paid',
        review_note = 'Pembayaran masuk setelah tahanan habis dan kuota penuh: refund penuh manual' WHERE id = p_enrollment;
      RETURN 'over_quota';
    END IF;
  END IF;
  UPDATE public.enrollments SET status = 'active', payment_status = 'paid' WHERE id = p_enrollment;
  RETURN 'active';
END $$;
REVOKE ALL ON FUNCTION public.academy_confirm_paid(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.academy_confirm_paid(uuid) TO service_role;

-- JFM: kuota 50, lokasi, versi syarat. (Tara, 29 Des 2026)
UPDATE public.programs p SET
  max_students = 50,
  location_text = 'Area Bantul, Yogyakarta. Lapangan bisa berpindah; lokasi tiap latihan diinformasikan sebelum hari latihan.',
  terms_version = 'jfm-2027-1',
  description = 'Program latihan 2 bulan bergaya summer camp, dari usia 11 tahun. Pemain terbaik berpeluang disalurkan ke klub Liga 1 sampai Liga 4 (peluang bagi pemain terpilih, bukan jaminan).'
FROM public.academies a JOIN public.venues v ON v.id = a.venue_id
WHERE p.academy_id = a.id AND v.slug = 'jogja-football-management';

-- SAKLAR PEMBAYARAN (JANGAN dijalankan di rilis pertama; jalankan sendiri setelah satu percobaan nyata berhasil):
--   UPDATE public.academies SET interest_only = false WHERE venue_id = (SELECT id FROM public.venues WHERE slug = 'jogja-football-management');
-- Menutup lagi:
--   UPDATE public.academies SET interest_only = true  WHERE venue_id = (SELECT id FROM public.venues WHERE slug = 'jogja-football-management');
