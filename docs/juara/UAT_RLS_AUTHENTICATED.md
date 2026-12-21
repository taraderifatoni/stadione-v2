# UAT RLS authenticated JUARA

Script: `scripts/juara/juara-uat.mjs`. Tiga pemeriksaan: (1) user ber-membership menulis dan membaca playbook klubnya sendiri; (2) user klub lain tidak bisa membaca klub, anggota, maupun playbook klub tersebut dan tidak bisa menulis ke sana (RPC maupun INSERT langsung); (3) `juara_bootstrap_club()` bisa dipanggil via RPC oleh user sah.

## Menjalankan
```
export SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=...
node scripts/juara/juara-uat.mjs --dry-run   # hanya validasi env
node scripts/juara/juara-uat.mjs             # jalankan sungguhan
```
Membuat dua akun `uat-*@example.invalid` dan dua klub "UAT Klub", lalu selalu menghapus semuanya (termasuk saat gagal). Jika baris `CLEANUP` melaporkan tidak lengkap, hapus manual. Kunci tidak pernah dicetak; service role hanya dipakai untuk membuat/menghapus akun dan data uji.

## Bukti
Isi hasil run di `docs/juara/RLS_RUNTIME_EVIDENCE.md`, pisahkan "anon TERVERIFIKASI" dan "authenticated TERVERIFIKASI". Jangan tandai produksi fully verified sebelum semua baris PASS.

## Catatan produksi (21 Des 2026)
Run pertama: 9/9 PASS. Cleanup lewat REST dengan service key dapat ditolak 403 pada tabel `juara_*`; script kini mencetak SQL pembersihan (hanya id klub uji) untuk dijalankan sebagai owner DB. Pemeriksaan `juara_players` lintas klub belum tercakup.
