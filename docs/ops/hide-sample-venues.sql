-- LANGKAH DATA PRODUKSI — JANGAN dijalankan otomatis. Disiapkan, menunggu persetujuan Tara.
-- Menyembunyikan dua venue contoh (seed) dari publik. Tidak menghapus data; bisa dibalik.
-- Jalankan setelah tes bayar di Iron Gym selesai.
-- Catatan: lapangan-futsal-surabaya punya 3 booking dan iron-gym-jakarta punya 8; cek dulu status
-- booking dan pembayarannya sebelum disembunyikan.

BEGIN;
UPDATE public.venues SET status = 'inactive'
WHERE slug IN ('iron-gym-jakarta', 'lapangan-futsal-surabaya');
-- cek hasil sebelum COMMIT:
SELECT slug, status FROM public.venues WHERE slug IN ('iron-gym-jakarta', 'lapangan-futsal-surabaya');
-- COMMIT;   -- buka komentar bila sudah benar
ROLLBACK;

-- Membalikkan:
-- UPDATE public.venues SET status = 'active' WHERE slug IN ('iron-gym-jakarta', 'lapangan-futsal-surabaya');
