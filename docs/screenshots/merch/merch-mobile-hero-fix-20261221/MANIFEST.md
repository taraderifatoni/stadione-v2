# MANIFEST — Bukti Visual Perbaikan Hero & Subnav Mobile `/merch`

| Field | Isi |
|---|---|
| Checkpoint | `merch-mobile-hero-fix-20261221` — kode commit `9453432c41b36746adcba459a8f492bc51b03bb2` (branch `feat/merch-v1`, commit lokal, belum di-push/deploy) |
| Build aplikasi | Next.js production build, BUILD_ID `PLjqfSBqWDCZxTxS7lvtO` (tsc + build exit 0); sebelum: BUILD_ID `4jn6TCBPRhezwPVTWgjCA` |
| Lingkungan | Local production server (`PORT=3123 npm run start`), `http://127.0.0.1:3123`, guest/tanpa login; koneksi read-only ke Supabase produksi via env VPS |
| Capture | Sesudah: 2026-12-21 08:56–08:57 WIB (Asia/Jakarta, UTC+7). Sebelum: 2026-12-21 08:40 WIB. agent-browser 0.33.1 (headless Chromium), zoom 1; viewport 1440×900, 1024×768, 768×1024, 390×844, 375×844 (viewport + full-page) |
| Konteks | Rute `/merch` (Katalog), guest; hero merch, bar subnav pill, kartu pratinjau jersey 2D. Data katalog statis/nyata modul merch tidak diubah |
| Acuan | Arahan Owner perbaikan "aneh" pada `/merch` mobile; shell & token `ACCENTS.merch`; `docs/VISUAL_ACCEPTANCE_STANDARD.md` |
| Review | **Pending** — `VISUAL REVIEW PENDING`; belum ada reviewer/Owner yang membuka gambar; reviewer & waktu review: TBD |
| Deploy produksi | **Belum** — hanya commit lokal `9453432`; push/deploy menunggu persetujuan Owner terpisah |

## Perubahan yang dibuktikan
- Mobile (`< 768px`): urutan hero diperbaiki dari **gambar jersey → judul** menjadi **kicker + judul → gambar jersey → lead + CTA**. Markup dipecah menjadi `.m-hero-copy` (display: contents di mobile) dengan `order` eksplisit untuk intro, art, lead, dan actions; gaya desktop 2 kolom tidak berubah.
- Mobile/tablet: subnav pill sebelumnya membungkus menjadi 2 baris; kini satu baris yang bisa digeser horizontal (`flex-nowrap overflow-x-auto`, scrollbar disembunyikan) sehingga chrome lebih ringkas dan tidak mendorong hero ke bawah.
- Di 1440×900 dan 1024×768 tidak ada perubahan tata letak yang diharapkan (subnav memang sudah satu baris); file sebelum/sesudah untuk dua viewport tersebut identik secara ukuran/visual, dicatat sebagai kontrol non-regresi.

## Deviasi & batasan
- Pada 390×844 dan 375×844 subnav menampilkan item awal (Katalog, Motif, Studio, Tim & Pesanan) dan item sisanya (Toko Resmi, Akun) dicapai dengan geser horizontal — pola yang disengaja untuk menghindari 2 baris.
- CTA hero berada di bawah lead pada mobile sehingga tidak terlihat di tangkapan viewport 390×844 tanpa scroll; full-page memuat bagian tersebut.
- Halaman merch lain (templates, studio, my, store) tidak diubah tampilannya selain subnav bersama yang kini scroll satu baris; tidak diambil screenshot ulang di checkpoint ini karena di luar cakupan perbaikan hero `/merch`.

## Langkah reproduksi
1. `cd /home/taradfs/stadione-merch && npx tsc --noEmit && npm run build` (env Supabase dari `/tmp/opencode/qa.env`) → BUILD_ID `PLjqfSBqWDCZxTxS7lvtO`.
2. Jalankan `PORT=3123 npm run start`; buka `http://127.0.0.1:3123/merch` sebagai guest.
3. Capture viewport + full-page di 1440×900, 1024×768, 768×1024, 390×844, 375×844 setelah service worker dibersihkan (`/tmp/opencode/capture.sh`).

## Pemeriksaan PM
- `npx tsc --noEmit` exit 0; `npm run build` exit 0; `git diff --check` exit 0.
- Overflow horizontal otomatis pada 5 viewport `/merch`: semuanya `scrollWidth == clientWidth`, `overflow:false`.
- Pemeriksaan gambar kunci oleh PM: before/after 390×844 dan 375×844 (urutan judul → art terverifikasi, subnav satu baris), after 1440×900 (kontrol desktop tidak berubah).
- Temuan yang diperbaiki sebelum capture final: subnav mobile sempat masih 2 baris pada capture antara → diubah menjadi satu baris scroll horizontal; seluruh screenshot `after-merch-*` diambil ulang dari build final `PLjqfSBqWDCZxTxS7lvtO` setelah perubahan kode terakhir.
- Tidak ada perubahan kode setelah capture final.
- Status review: **VISUAL REVIEW PENDING** — keputusan `VISUALLY ACCEPTED` hanya oleh reviewer/Owner setelah membuka gambar.

## Bukti

### Sebelum (build `4jn6TCBPRhezwPVTWgjCA`, kode pra-perubahan)
- [`before-merch-1440x900-viewport.png`](./before-merch-1440x900-viewport.png) — before merch 1440×900 viewport (kontrol desktop)
- [`before-merch-1440x900-full.png`](./before-merch-1440x900-full.png) — before merch 1440×900 full-page
- [`before-merch-1024x768-viewport.png`](./before-merch-1024x768-viewport.png) — before merch 1024×768 viewport
- [`before-merch-1024x768-full.png`](./before-merch-1024x768-full.png) — before merch 1024×768 full-page
- [`before-merch-768x1024-viewport.png`](./before-merch-768x1024-viewport.png) — before merch 768×1024 viewport (subnav 2 baris)
- [`before-merch-768x1024-full.png`](./before-merch-768x1024-full.png) — before merch 768×1024 full-page
- [`before-merch-390x844-viewport.png`](./before-merch-390x844-viewport.png) — before merch 390×844 viewport (art di atas judul, subnav 2 baris)
- [`before-merch-390x844-full.png`](./before-merch-390x844-full.png) — before merch 390×844 full-page
- [`before-merch-375x844-viewport.png`](./before-merch-375x844-viewport.png) — before merch 375×844 viewport
- [`before-merch-375x844-full.png`](./before-merch-375x844-full.png) — before merch 375×844 full-page

### Sesudah (build `PLjqfSBqWDCZxTxS7lvtO`)
- [`after-merch-1440x900-viewport.png`](./after-merch-1440x900-viewport.png) — after merch 1440×900 viewport (kontrol desktop)
- [`after-merch-1440x900-full.png`](./after-merch-1440x900-full.png) — after merch 1440×900 full-page
- [`after-merch-1024x768-viewport.png`](./after-merch-1024x768-viewport.png) — after merch 1024×768 viewport
- [`after-merch-1024x768-full.png`](./after-merch-1024x768-full.png) — after merch 1024×768 full-page
- [`after-merch-768x1024-viewport.png`](./after-merch-768x1024-viewport.png) — after merch 768×1024 viewport (subnav satu baris)
- [`after-merch-768x1024-full.png`](./after-merch-768x1024-full.png) — after merch 768×1024 full-page
- [`after-merch-390x844-viewport.png`](./after-merch-390x844-viewport.png) — after merch 390×844 viewport (judul → art → lead, subnav satu baris)
- [`after-merch-390x844-full.png`](./after-merch-390x844-full.png) — after merch 390×844 full-page
- [`after-merch-375x844-viewport.png`](./after-merch-375x844-viewport.png) — after merch 375×844 viewport
- [`after-merch-375x844-full.png`](./after-merch-375x844-full.png) — after merch 375×844 full-page
