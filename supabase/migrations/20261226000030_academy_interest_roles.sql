-- Minat akademi: siapa yang mengisi (pemain sendiri atau orang tua/wali), nomor kontak, dan nama wali untuk pemain di bawah 18.
-- Aditif: hanya menambah kolom pada academy_interests (migrasi 20261226000020). Jangan dijalankan di produksi tanpa persetujuan Owner (diketik).
ALTER TABLE public.academy_interests ADD COLUMN IF NOT EXISTS filler text NOT NULL DEFAULT 'wali' CHECK (filler IN ('pemain', 'wali'));
ALTER TABLE public.academy_interests ADD COLUMN IF NOT EXISTS contact_phone text;
ALTER TABLE public.academy_interests ADD COLUMN IF NOT EXISTS guardian_name text;
