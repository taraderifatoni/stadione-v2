# Uji ujung ke ujung lokal (tanpa Docker, tanpa produksi)

Menjalankan aplikasi asli terhadap Postgres lokal + PostgREST + pengganti endpoint auth (`auth.js`, hanya untuk uji,
mengeluarkan pengguna dari token uji: pembeli, pembeli kedua, mitra A, mitra B, admin). Tidak menyentuh Supabase asli.

1. Postgres 16 lokal di socket /tmp port 5544 (user `pgt`), file `/tmp/base.sql` berisi peran dan skema auth kosong.
2. Unduh binary PostgREST (static) ke /tmp/pgrst/postgrest.
3. `node auth.js &` (port 54321, juga meneruskan /rest/v1 ke PostgREST port 54330).
4. `bash reset.sh` membuat database `e2e` dari semua migrasi dan seed.
5. Jalankan `next dev -p 3055` dengan `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321`, kunci dari `keys.js`, `MERCH_ADMIN_EMAILS=admin@t.test`.
6. `node t2.js` (alur, akses silang, chat, mediasi, nego, CS, batal, susulan) dan `node t3.js` (daftar harga).
Catatan: harga di-cache 1 menit di server; jalankan t2 sebelum t3 atau tunggu semenit setelah mengubah harga.
Path skrip masih mengacu ke /tmp/e2e; salin folder ini ke sana.
