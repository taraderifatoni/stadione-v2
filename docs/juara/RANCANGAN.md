# Rancangan: Juara di bawah stadione.pro/juara

Tanggal: 2026-12-23. Basis kode: main 3451f7d. Cabang kerja: claude/project-thread-dw4cik.

## 1. Temuan (alur pendaftaran klub sampai pemakaian harian)
Kabar baik: seluruh halaman Juara sudah hidup di jalur /juara/* dan semua tautan di dalam kode sudah memakai awalan /juara. Jadi pindah alamat hanya soal pengalihan host dan cookie, bukan menulis ulang halaman.

Yang aneh atau kurang di jalan pengguna:
1. Alamat: juara.stadione.pro masih "menulis ulang" ke /juara; belum ada pengalihan ke alamat baru. Cookie login terikat host (tanpa atribut domain), jadi pengguna lama harus masuk sekali lagi di alamat baru.
2. Daftar klub: setelah berhasil, pengguna dipaksa klik "Lanjut ke Masuk" lalu mengetik email dan sandi lagi. Seharusnya langsung masuk.
3. Masuk: tidak ada "Lupa kata sandi". Tidak ada parameter next, jadi tautan dalam yang dibuka saat belum masuk jatuh ke dashboard. Pengguna yang sudah masuk masih melihat halaman masuk dan daftar.
4. Undangan anggota: API mengembalikan 501 NOT_IMPLEMENTED, tidak ada halaman Tim. Klub dengan 6 peran tidak bisa mengundang siapa pun.
5. Bahasa yang membocorkan sistem: "Data terlindungi RLS", "(W08)", kartu "Kebijakan akses", peran dan status tampil kode mentah (OWNER, DRAFT), lencana "Draf" permanen di topbar, kolom cari yang tidak berfungsi, catatan "Klik Tutup atau latar untuk kembali".
6. Tidak ada pintu masuk dari stadione.pro (tidak ada tautan "Untuk klub"), dan /juara untuk pengunjung baru langsung dilempar ke login, tanpa halaman jualan.
7. Formulir: wizard dan impor skuad perlu dicek supaya memakai pilihan, bukan ketik bebas.
8. PDF masih bertuliskan "JUARA.STADIONE.PRO".
9. HP: sidebar jadi drawer, tapi belum terasa seperti aplikasi (tidak ada bilah bawah).

## 2. Keputusan alamat
Alamat baru: https://stadione.pro/juara. Alias lama juara.stadione.pro/<jalur> dialihkan 308 ke https://stadione.pro/juara/<jalur> (query dipertahankan). Rute /api dan /_next tidak ikut dialihkan (sudah dilewati proxy); tautan undangan dan callback lama /auth/callback?code= ikut dialihkan karena melewati jalur biasa. Cookie sesi tidak bisa dibawa lintas host, jadi satu kali masuk ulang untuk pengguna lama (dicatat di catatan rilis, tidak ada perubahan data).
Langkah server yang disiapkan (TIDAK dijalankan): pastikan Traefik tetap menerima Host juara.stadione.pro ke layanan yang sama (agar pengalihan jalan) dan DNS tidak diubah; setelah beberapa minggu alias boleh dibiarkan selamanya.

## 3. Pembagian kerja
Saya (Claude) kerjakan sendiri: pengalihan host, auth (masuk otomatis setelah daftar, next, lupa kata sandi, redirect bila sudah masuk), API undangan beserta izin, tes. Semuanya di cabang utama thread ini.
Opencode (OC-1, cabang feat/juara/copy-tampilan): bahasa dan tampilan. Ganti semua bahasa sistem jadi bahasa jualan, label peran dan status manusiawi, hapus kolom cari palsu dan lencana Draf, rapikan HP seperti aplikasi (bilah bawah), terapkan brand kit (gaya sama dengan Stadione, header dan font), formulir jadi pilihan.
Agy (AG-1, cabang feat/juara/landing-tim): (a) halaman jualan publik di /juara untuk pengunjung belum masuk, dengan tombol Daftarkan klub dan Masuk; (b) halaman Tim /juara/team dengan formulir undang (email, peran dari dropdown) memakai kontrak API di bawah.
Kontrak API undangan (saya yang membuat sisi server): POST /api/juara/v1/members/invite {email, role} → 201 {ok:true}; GET /api/juara/v1/members → {members:[{email,role,status}]}.
Tiap pekerja memakai git worktree sendiri dari cabang ini, dan wajib: npm run lint, npx tsc --noEmit, node --test tests/juara/*.test.ts lolos sebelum lapor.

## 4. Tanda selesai
- A: GET juara.stadione.pro/vision?x=1 → 308 ke stadione.pro/juara/vision?x=1; tes routing hijau.
- B: daftar klub langsung berakhir di dashboard tanpa ketik ulang; tautan dalam tanpa sesi kembali ke halaman itu setelah masuk; lupa kata sandi bekerja.
- C: Owner bisa mengundang dan melihat daftar tim; peran lain ditolak 403.
- D: tidak ada kata RLS, W08, DOKU, kode peran mentah di layar mana pun; foto layar 390 dan 1440 diambil.
- E: lint, tsc, tes hijau; tidak ada deploy.

## 5. Pertanyaan untuk Tara (disampaikan sekali di akhir)
1. Pengguna lama diminta masuk ulang di alamat baru: setuju?
2. Pengunjung baru lihat halaman jualan dulu (usulan) atau langsung form daftar?
