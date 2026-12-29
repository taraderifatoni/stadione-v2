-- JFM: biaya berbeda menurut usia dan ditanyakan ke admin lewat chat (Tara, 29 Des 2026). Tambahan saja, aman dijalankan ulang.
-- programs.price_on_request = true: biaya tidak ditampilkan dan pembayaran online tidak bisa dibuat dari halaman publik.
ALTER TABLE public.programs ADD COLUMN IF NOT EXISTS price_on_request boolean NOT NULL DEFAULT false;

UPDATE public.programs p SET
  price_on_request = true,
  price = 0,                                  -- nominal tetap dicabut dari data publik; penjaga di server menolak pendaftaran/bayar untuk program ini
  duration_text = '2 bulan',
  terms_version = 'jfm-2027-2',               -- syarat tanpa nominal rupiah
  description = 'Program latihan 2 bulan bergaya summer camp untuk pemain usia 11 tahun ke atas: terukur, didampingi pelatih berpengalaman. Pemain terbaik berpeluang disalurkan ke klub Liga 1 sampai Liga 4 (peluang bagi pemain terpilih, bukan jaminan).'
FROM public.academies a JOIN public.venues v ON v.id = a.venue_id
WHERE p.academy_id = a.id AND v.slug = 'jogja-football-management';

UPDATE public.academies a SET
  description = 'Banyak pemain muda sudah tersalurkan ke tim-tim liga bersama Jogja Football Management. Program latihan yang terukur, didampingi pelatih-pelatih berpengalaman. Raih impianmu bersama JFM.'
FROM public.venues v WHERE v.id = a.venue_id AND v.slug = 'jogja-football-management';
