-- Isi halaman Wondher Gym & Pilates dari situs resmi wondher.fit dan Google Maps (30 Des 2026).
-- Aditif, aman diulang: foto hanya diisi bila masih kosong, alamat hanya dilengkapi bila masih bentuk awal.
UPDATE public.venues
SET photos = '["/photos/partners/wondher-studio.jpg","/photos/partners/wondher-ruang-pilates.jpg","/photos/partners/wondher-alat-gym.jpg","/photos/partners/wondher-logo.jpg"]'::jsonb,
    updated_at = now()
WHERE slug = 'wondher-gym' AND (photos IS NULL OR photos::text IN ('[]', 'null', '""'));

UPDATE public.venues
SET address = 'Jl. Rajawali Raya No. 86, Condongcatur, Depok, Sleman', updated_at = now()
WHERE slug = 'wondher-gym' AND address = 'Jl. Rajawali Raya No. 86';
