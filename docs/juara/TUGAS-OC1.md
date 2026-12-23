# OC-1 (Opencode): bahasa dan tampilan Juara
Cabang: feat/juara/copy-tampilan dari claude/project-thread-dw4cik. Worktree sendiri: git worktree add ../wt-oc1 -b feat/juara/copy-tampilan origin/claude/project-thread-dw4cik (atau origin/main bila sudah di-merge)
Baca docs/juara/RANCANGAN.md bagian 1 butir 5, 7, 8, 9.
Kerjakan (hanya src/components/juara/*, src/app/juara/** selain halaman login/signup/auth, src/lib/juara/pdf.ts):
1. Ganti semua bahasa sistem jadi bahasa jualan: "Data terlindungi RLS", "(W08)", kartu "Kebijakan akses", catatan "Klik Tutup atau latar...".
2. Peran dan status tampil label manusiawi lewat satu fungsi di src/lib/juara/labels.ts (OWNER=Pemilik klub, CEO, SPORTING_DIRECTOR=Direktur olahraga, HEAD_COACH=Pelatih kepala, FINANCE_CONTROLLER=Keuangan, CLUB_SECRETARY=Sekretaris klub; DRAFT=Draf dst) plus tes di tests/juara/labels.test.ts.
3. Hapus kolom cari yang tidak berfungsi dan lencana "Draf" permanen di topbar.
4. PDF: ganti teks "JUARA.STADIONE.PRO" jadi "Stadione JUARA".
5. HP: bilah navigasi bawah (4 menu) seperti aplikasi, sidebar tetap untuk desktop. Terapkan warna dan font brand kit sesuai gaya Stadione.
6. Periksa wizard dan impor skuad: input yang bisa jadi pilihan diubah jadi dropdown/pilihan.
Aturan Tara (wajib): baca dulu panduan brand kit di C:\Users\Lenovo\Downloads\Stadione_Brand_Kit_Web_v3 (atau /mnt/project-files/Stadione-Brand-Kit.pdf). Gaya sama dengan Stadione.pro, teks bahasa jualan dalam bahasa Indonesia, JANGAN bocorkan sistem (tanpa kata RLS, DOKU, W08, kode peran mentah). Formulir pakai dropdown/pilihan, bukan ketik bebas. Tampilan HP harus terasa seperti aplikasi. Next.js di repo ini versi baru: baca node_modules/next/dist/docs/ sebelum menulis kode. JANGAN sentuh: src/proxy.ts, src/lib/juara/routing.ts, src/lib/juara/server/*, src/app/api/*, database/, deploy/. JANGAN deploy. Sebelum lapor jalankan: npx tsc --noEmit, npm run lint, node --test tests/juara/*.test.ts, semuanya harus lolos. Commit di cabang kamu dan push. Lapor: daftar berkas diubah + hasil tiga perintah.
