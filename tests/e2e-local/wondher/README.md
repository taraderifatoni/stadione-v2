# Uji putaran penuh "kunjungan pertama" (Wondher), lokal tanpa produksi

Postgres 16 lokal + PostgREST + pengganti endpoint auth (`auth.js`, hanya uji; token JWT uji ditandatangani `keys.js`).
1. Buat database kosong `e2e2`, jalankan `base.sql` (peran, skema auth, tanpa tabel notifications), lalu SEMUA migrasi `supabase/migrations/*.sql` berurutan (lewati yang butuh pg_cron/storage).
2. Seed: pengguna a1 (pengunjung), a2 (owner Wondher, venue_roles), a3 (manajer "Venue Lain"), a5 (platform_admin); venue `venue-lain`.
3. `node auth.js &`, `postgrest pgrst.conf &` (jalur DB di pgrst.conf sesuaikan), `next dev -p 3056` dengan `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321` dan kunci dari `keys.js`.
4. `node round.cjs`: permintaan, usul waktu, balasan, konfirmasi, hasil untuk pengunjung, dan akses silang (manajer venue lain ditolak).
Tangkapan layar: `shot.cjs` (menulis ke /mnt/project-files/mitra-asli/).

## Pendaftaran berbayar JFM (PR 66)
`paid-enroll.cjs`: saklar, syarat, kuota 50, bayar (callback bertanda tangan), kedaluwarsa 2 jam, rebutan tempat terakhir, bayar telat saat penuh. Pengganti DOKU lokal: `doku.js` di folder rig (port 54400; jalankan next dengan DOKU_API_BASE=http://localhost:54400 DOKU_CLIENT_ID=testclient DOKU_SECRET_KEY=testsecret). `shot-jfm.cjs`: tangkapan layar.
