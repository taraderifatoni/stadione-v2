-- Studio jersey baru: desain koleksi, warna per bagian, dan lapisan logo/teks.
-- Hanya menambah satu kolom. Desain dan pesanan lama tetap memakai art = null dan tidak berubah.
-- Jalankan SEBELUM kode studio baru dirilis, karena kode membaca kolom ini.
begin;

alter table public.merch_designs
  add column if not exists art jsonb;

alter table public.merch_designs
  drop constraint if exists merch_designs_art_shape;
alter table public.merch_designs
  add constraint merch_designs_art_shape check (
    art is null or (jsonb_typeof(art) = 'object' and pg_column_size(art) <= 16384)
  );

comment on column public.merch_designs.art is
  'Spesifikasi studio baru (src/lib/merch/art/spec.ts). Null berarti desain lama berbasis motif 0-29.';

commit;
