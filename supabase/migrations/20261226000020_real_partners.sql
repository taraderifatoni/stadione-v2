-- Bersihkan mitra dummy; sisakan mitra nyata (Wondher Gym, Jogja Football Management).
-- JANGAN dijalankan di produksi tanpa persetujuan Owner (diketik). Tidak ada DELETE: mitra dummy
-- hanya disembunyikan (status 'inactive'), datanya dicadangkan dulu di tabel partner_cleanup_backup.

CREATE TABLE IF NOT EXISTS public.partner_cleanup_backup (
  id bigserial PRIMARY KEY,
  batch text NOT NULL,
  source_table text NOT NULL,
  row_data jsonb NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.partner_cleanup_backup ENABLE ROW LEVEL SECURITY; -- tanpa policy: hanya service_role

-- Mode "minat saja" untuk akademi yang belum membuka pembayaran online.
ALTER TABLE public.academies ADD COLUMN IF NOT EXISTS interest_only boolean NOT NULL DEFAULT false;
ALTER TABLE public.programs ADD COLUMN IF NOT EXISTS duration_text text; -- mis. '2 bulan, sekali bayar'

CREATE TABLE IF NOT EXISTS public.academy_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  child_name text NOT NULL,
  birth_date date NOT NULL,
  gender text CHECK (gender IN ('male', 'female')),
  relationship text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_academy_interests_once
  ON public.academy_interests(program_id, parent_user_id, lower(child_name), birth_date);
ALTER TABLE public.academy_interests ENABLE ROW LEVEL SECURITY; -- tulis/baca lewat API server (service_role)

DO $$
DECLARE v_ids uuid[];
BEGIN
  -- Hanya sekali: bila batch ini sudah pernah dicadangkan, jangan menyembunyikan mitra yang ditambahkan sesudahnya.
  IF EXISTS (SELECT 1 FROM public.partner_cleanup_backup WHERE batch = '20261226') THEN RETURN; END IF;
  SELECT array_agg(id) INTO v_ids FROM public.venues
    WHERE slug NOT IN ('wondher-gym', 'jogja-football-management');

  INSERT INTO public.partner_cleanup_backup (batch, source_table, row_data)
    SELECT '20261226', 'venues', to_jsonb(v) FROM public.venues v WHERE v.id = ANY(v_ids);
  INSERT INTO public.partner_cleanup_backup (batch, source_table, row_data)
    SELECT '20261226', 'academies', to_jsonb(a) FROM public.academies a WHERE a.venue_id = ANY(v_ids);
  INSERT INTO public.partner_cleanup_backup (batch, source_table, row_data)
    SELECT '20261226', 'programs', to_jsonb(p) FROM public.programs p JOIN public.academies a ON a.id = p.academy_id WHERE a.venue_id = ANY(v_ids);

  UPDATE public.programs SET is_active = false
    WHERE academy_id IN (SELECT id FROM public.academies WHERE venue_id = ANY(v_ids));
  UPDATE public.venues SET status = 'inactive', updated_at = now() WHERE id = ANY(v_ids);
END $$;

-- Wondher Gym & Pilates (gym dan studio Pilates khusus perempuan). Sumber: situs resmi wondher.fit
-- (dibuka 26 Des 2026) + aplikasi Play Store resmi; nama sama dengan akun Instagram @wondhergym.
-- Alamat, jam buka, telepon dari situs resmi. Belum ada paket/harga di Stadione, jadi tidak ada booking
-- atau pembayaran yang bisa dibuat (member mereka memakai aplikasi sendiri).
INSERT INTO public.venues (name, slug, address, city, phone, operating_hours, active_domains, status)
VALUES ('Wondher Gym & Pilates', 'wondher-gym', 'Jl. Rajawali Raya No. 86', 'Yogyakarta', '+62 813-2761-288',
  '{"open":"06:00","close":"21:00"}', '["membership"]', 'active')
ON CONFLICT (slug) DO NOTHING;

-- Jogja Football Management: akademi sepak bola Yogyakarta, usia 11 tahun ke atas.
-- Untuk sementara hanya pendaftaran minat (interest_only), tanpa pembayaran online.
INSERT INTO public.venues (name, slug, city, active_domains, status)
VALUES ('Jogja Football Management', 'jogja-football-management', 'Yogyakarta', '["academy"]', 'active')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.academies (venue_id, name, sport_type, description, age_groups, interest_only)
SELECT v.id, 'Jogja Football Management', 'football',
  'Pembinaan sepak bola berjenjang di Yogyakarta untuk pemain usia 11 tahun ke atas, dengan fokus pada mental dan karakter.',
  ARRAY['U-12','U-13','U-14','U-15','U-16','U-17','U-18'], true
FROM public.venues v
WHERE v.slug = 'jogja-football-management'
  AND NOT EXISTS (SELECT 1 FROM public.academies a WHERE a.venue_id = v.id);

-- Rp2.000.000 sekali bayar untuk program latihan 2 bulan bergaya summer camp (konfirmasi Tara, 26 Des 2026).
-- Jadwal mulai, tempat dan kuota belum ada: kuota dikosongkan, pembayaran online tetap mati (interest_only).
INSERT INTO public.programs (academy_id, name, age_group, description, price, billing_cycle, duration_text, max_students)
SELECT a.id, 'Program Latihan 2 Bulan JFM', '11-17+',
  'Program latihan 2 bulan bergaya summer camp, dari usia 11 tahun. Pemain terbaik berpeluang disalurkan ke klub Liga 1 sampai Liga 4 (peluang bagi pemain terpilih, bukan jaminan). Daftar minat dulu; tim Stadione akan mengabari begitu pendaftaran dibuka.',
  2000000, 'monthly', '2 bulan, sekali bayar', NULL
FROM public.academies a JOIN public.venues v ON v.id = a.venue_id
WHERE v.slug = 'jogja-football-management'
  AND NOT EXISTS (SELECT 1 FROM public.programs p WHERE p.academy_id = a.id);
