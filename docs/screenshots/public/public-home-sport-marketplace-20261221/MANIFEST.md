# MANIFEST — Bukti Visual Public Marketplace (A-lite: Home + /venues)

| Field | Isi |
|---|---|
| Checkpoint | `public-home-sport-marketplace-20261221` — kode commit `9453432c41b36746adcba459a8f492bc51b03bb2` (branch `feat/merch-v1`, commit lokal, belum di-push/deploy) |
| Build aplikasi | Next.js production build, BUILD_ID `PLjqfSBqWDCZxTxS7lvtO` (tsc + build exit 0); sebelum: BUILD_ID `4jn6TCBPRhezwPVTWgjCA` |
| Lingkungan | Local production server (`PORT=3123 npm run start`), `http://127.0.0.1:3123`, guest/tanpa login; koneksi read-only ke Supabase produksi via env VPS (tanpa operasi tulis) |
| Capture | Sesudah: 2026-12-21 08:55–08:57 WIB (Asia/Jakarta, UTC+7). Sebelum: 2026-12-21 08:39–08:40 WIB. agent-browser 0.33.1 (headless Chromium), Node v24.16.0, zoom 1; viewport 1440×900, 1024×768, 768×1024, 390×844, 375×844 (viewport + full-page); state 1440×900 dan 390×844 |
| Konteks | Rute `/` (home marketplace), `/venues`, `/venues?q=futsal` (filter), `/venues?q=zzz` (empty state); state tambahan: fokus input pencarian home (terisi `futsal`), drawer mobile terbuka. Dataset: 24 venue aktif, 27 lapangan aktif, 52 pricing rule aktif; `venues.photos` kosong di semua venue. Hitungan hasil filter: futsal 8, mini soccer 11, basket 2, fitness 1, akademi 1, tanpa query 24, `zzz` 0 |
| Acuan | Arah Owner: **A-lite** — marketplace gaya Sweatpals/SeatGeek dengan tile ilustrasi; `docs/design/MOBBIN-REFERENSI-20261221.md` (11 referensi Mobbin: Sweatpals home/schedule, SeatGeek, OpenTable, Peerspace, Fresha, Meetup, Agoda, Gymshark Training, Open); token shell `S`/`C`/`ACCENTS` di `src/lib/design.ts`; `docs/VISUAL_ACCEPTANCE_STANDARD.md` |
| Review | **Pending** — `VISUAL REVIEW PENDING`; belum ada reviewer/Owner yang membuka gambar; reviewer & waktu review: TBD |
| Deploy produksi | **Belum** — hanya commit lokal `9453432`; push/deploy menunggu persetujuan Owner terpisah |

## Penyebab "aneh" yang diperbaiki
- Tidak ada fotografi venue (`venues.photos` kosong) → tile kartu memakai ilustrasi lapangan/layanan SVG + gradient deterministik per cabang (`src/lib/sport-art.tsx`), bukan 3 kotak ikon identik.
- Hero dulu banner marketing → kini alat pencarian yang benar-benar submit ke `/venues?q=`, dengan chip cabang olahraga dan spotlight venue nyata (nama, kota, jumlah lapangan, harga mulai dari pricing rule aktif).
- `/venues` dulu punya input cari yang tidak berfungsi → kini membaca `?q=`, memfilter nama/kota/slug/domain/cabang, menampilkan jumlah hasil, chip filter, reset, dan empty state.
- Tiga lapis chrome di desktop (sidebar + judul "Stadione" di TopBar + subnav) → judul duplikat disembunyikan di desktop pada home (`hideTitleOnDesktop`); sidebar tetap memuat brand.
- Grid/list monoton di mobile → home memakai rail horizontal untuk rekomendasi, `/venues` memakai grid padat 2 kolom agar semua hasil terbaca.
- Search input home mobile memotong placeholder di tengah kata → placeholder dipendekkan menjadi "Cari futsal, basket" (terbaca utuh di 390/375).

## Deviasi & batasan
- Foto venue belum tersedia; ilustrasi SVG/gradient adalah pengganti yang disengaja dan slot foto kartu siap diisi saat `photos` terisi.
- Harga "Mulai dari" hanya tampil bila venue punya pricing rule aktif (semua 24 venue saat ini punya); satuan `/jam`.
- Tile Fitness dan Akademi menuju modul `/fitness` dan `/academy`; Futsal, Mini Soccer, Basket menuju `/venues?q=...`.
- Tile "Venue" netral dipakai untuk venue tanpa petunjuk cabang di nama (mis. `Lapangan Madukismo`) agar tidak menebak cabang.
- Pada state empty (`q=zzz`), halaman lebih pendek dari viewport sehingga file full-page identik dengan viewport.
- Bukti "sebelum" berasal dari build `4jn6TCBPRhezwPVTWgjCA` (kode pra-perubahan) di server lokal yang sama; bukan dari live produksi.
- Alur login, booking, pembayaran, dan modul JUARA tidak disentuh/diuji di checkpoint ini.

## Langkah reproduksi
1. `cd /home/taradfs/stadione-merch && npx tsc --noEmit && npm run build` (env Supabase dari `/tmp/opencode/qa.env`) → BUILD_ID `PLjqfSBqWDCZxTxS7lvtO`.
2. Jalankan `PORT=3123 npm run start`; buka `/`, `/venues`, `/venues?q=futsal`, `/venues?q=zzz` di `http://127.0.0.1:3123`.
3. Capture viewport + full-page di 1440×900, 1024×768, 768×1024, 390×844, 375×844 setelah service worker dibersihkan (`/tmp/opencode/capture.sh`).
4. State: fokus + ketik `futsal` di `#home-venue-search` (1440×900); buka drawer via `button[aria-label="Buka menu"]` (390×844).

## Pemeriksaan PM
- `npx tsc --noEmit` exit 0; `npm run build` exit 0; `git diff --check` exit 0.
- Overflow horizontal otomatis pada 19 tangkapan (home 5 viewport, venues 5, futsal 2, empty 2, merch 5): semuanya `scrollWidth == clientWidth`, `overflow:false`.
- Pemeriksaan gambar kunci oleh PM: home 1440×900 & 1024×768 & 390×844, venues 1440×900 & 390×844, venues futsal, venues empty 390×844, state fokus search 1440×900, state drawer mobile 390×844, serta bukti sebelum/sesudah merch 390×844 & 375×844.
- Temuan yang diperbaiki sebelum capture final:
  1. Venue yang hanya punya domain `booking` sempat diklasifikasikan Futsal → `classifyVenue` kini membiarkan venue tanpa petunjuk cabang tetap netral (`Venue`); terverifikasi "Lapangan Madukismo" memakai tile Venue.
  2. Hitungan di tile cabang berbeda dari hasil filter `/venues?q=` → `tileCount` memakai matcher yang sama (`matchesDirectoryQuery`); terverifikasi Futsal 8=8, Mini Soccer 11=11, Basket 2=2, Fitness 1=1, Akademi 1=1.
  3. `/venues` mobile memakai rail horizontal sehingga hasil tersembunyi → grid padat 2 kolom untuk halaman direktori.
  4. Placeholder pencarian home terpotong di mobile → dipendekkan, terbaca utuh.
- Semua screenshot `after-*` dan `state-*` diambil ulang dari build final `PLjqfSBqWDCZxTxS7lvtO` setelah perubahan kode terakhir; tidak ada perubahan kode setelah capture.
- Status review: **VISUAL REVIEW PENDING** — keputusan `VISUALLY ACCEPTED` hanya oleh reviewer/Owner setelah membuka gambar.

## Bukti

### Sebelum (build `4jn6TCBPRhezwPVTWgjCA`, kode pra-perubahan)
- [`before-home-1440x900-viewport.png`](./before-home-1440x900-viewport.png) — before home 1440×900 viewport (hero banner, 3 kotak ikon, kartu datar)
- [`before-home-1440x900-full.png`](./before-home-1440x900-full.png) — before home 1440×900 full-page
- [`before-home-1024x768-viewport.png`](./before-home-1024x768-viewport.png) — before home 1024×768 viewport
- [`before-home-1024x768-full.png`](./before-home-1024x768-full.png) — before home 1024×768 full-page
- [`before-home-768x1024-viewport.png`](./before-home-768x1024-viewport.png) — before home 768×1024 viewport
- [`before-home-768x1024-full.png`](./before-home-768x1024-full.png) — before home 768×1024 full-page
- [`before-home-390x844-viewport.png`](./before-home-390x844-viewport.png) — before home 390×844 viewport
- [`before-home-390x844-full.png`](./before-home-390x844-full.png) — before home 390×844 full-page
- [`before-home-375x844-viewport.png`](./before-home-375x844-viewport.png) — before home 375×844 viewport
- [`before-home-375x844-full.png`](./before-home-375x844-full.png) — before home 375×844 full-page
- [`before-venues-1440x900-viewport.png`](./before-venues-1440x900-viewport.png) — before /venues 1440×900 viewport (search belum berfungsi, kartu teks datar)
- [`before-venues-1440x900-full.png`](./before-venues-1440x900-full.png) — before /venues 1440×900 full-page
- [`before-venues-1024x768-viewport.png`](./before-venues-1024x768-viewport.png) — before /venues 1024×768 viewport
- [`before-venues-1024x768-full.png`](./before-venues-1024x768-full.png) — before /venues 1024×768 full-page
- [`before-venues-768x1024-viewport.png`](./before-venues-768x1024-viewport.png) — before /venues 768×1024 viewport
- [`before-venues-768x1024-full.png`](./before-venues-768x1024-full.png) — before /venues 768×1024 full-page
- [`before-venues-390x844-viewport.png`](./before-venues-390x844-viewport.png) — before /venues 390×844 viewport
- [`before-venues-390x844-full.png`](./before-venues-390x844-full.png) — before /venues 390×844 full-page
- [`before-venues-375x844-viewport.png`](./before-venues-375x844-viewport.png) — before /venues 375×844 viewport
- [`before-venues-375x844-full.png`](./before-venues-375x844-full.png) — before /venues 375×844 full-page

### Sesudah — Home `/` (build `PLjqfSBqWDCZxTxS7lvtO`)
- [`after-home-1440x900-viewport.png`](./after-home-1440x900-viewport.png) — after home 1440×900 viewport
- [`after-home-1440x900-full.png`](./after-home-1440x900-full.png) — after home 1440×900 full-page
- [`after-home-1024x768-viewport.png`](./after-home-1024x768-viewport.png) — after home 1024×768 viewport
- [`after-home-1024x768-full.png`](./after-home-1024x768-full.png) — after home 1024×768 full-page
- [`after-home-768x1024-viewport.png`](./after-home-768x1024-viewport.png) — after home 768×1024 viewport
- [`after-home-768x1024-full.png`](./after-home-768x1024-full.png) — after home 768×1024 full-page
- [`after-home-390x844-viewport.png`](./after-home-390x844-viewport.png) — after home 390×844 viewport
- [`after-home-390x844-full.png`](./after-home-390x844-full.png) — after home 390×844 full-page
- [`after-home-375x844-viewport.png`](./after-home-375x844-viewport.png) — after home 375×844 viewport
- [`after-home-375x844-full.png`](./after-home-375x844-full.png) — after home 375×844 full-page

### Sesudah — Direktori `/venues`
- [`after-venues-1440x900-viewport.png`](./after-venues-1440x900-viewport.png) — after venues 1440×900 viewport
- [`after-venues-1440x900-full.png`](./after-venues-1440x900-full.png) — after venues 1440×900 full-page
- [`after-venues-1024x768-viewport.png`](./after-venues-1024x768-viewport.png) — after venues 1024×768 viewport
- [`after-venues-1024x768-full.png`](./after-venues-1024x768-full.png) — after venues 1024×768 full-page
- [`after-venues-768x1024-viewport.png`](./after-venues-768x1024-viewport.png) — after venues 768×1024 viewport
- [`after-venues-768x1024-full.png`](./after-venues-768x1024-full.png) — after venues 768×1024 full-page
- [`after-venues-390x844-viewport.png`](./after-venues-390x844-viewport.png) — after venues 390×844 viewport
- [`after-venues-390x844-full.png`](./after-venues-390x844-full.png) — after venues 390×844 full-page
- [`after-venues-375x844-viewport.png`](./after-venues-375x844-viewport.png) — after venues 375×844 viewport
- [`after-venues-375x844-full.png`](./after-venues-375x844-full.png) — after venues 375×844 full-page

### Sesudah — State interaksi
- [`after-venues-futsal-1440x900-viewport.png`](./after-venues-futsal-1440x900-viewport.png) — `/venues?q=futsal` 1440×900 viewport (8 venue, chip Futsal aktif, count + reset)
- [`after-venues-futsal-1440x900-full.png`](./after-venues-futsal-1440x900-full.png) — `/venues?q=futsal` 1440×900 full-page
- [`after-venues-futsal-390x844-viewport.png`](./after-venues-futsal-390x844-viewport.png) — `/venues?q=futsal` 390×844 viewport
- [`after-venues-futsal-390x844-full.png`](./after-venues-futsal-390x844-full.png) — `/venues?q=futsal` 390×844 full-page
- [`after-venues-empty-1440x900-viewport.png`](./after-venues-empty-1440x900-viewport.png) — `/venues?q=zzz` 1440×900 viewport (empty state 0 venue)
- [`after-venues-empty-1440x900-full.png`](./after-venues-empty-1440x900-full.png) — `/venues?q=zzz` 1440×900 full-page
- [`after-venues-empty-390x844-viewport.png`](./after-venues-empty-390x844-viewport.png) — `/venues?q=zzz` 390×844 viewport
- [`after-venues-empty-390x844-full.png`](./after-venues-empty-390x844-full.png) — `/venues?q=zzz` 390×844 full-page
- [`state-home-search-focus-1440x900.png`](./state-home-search-focus-1440x900.png) — state fokus input home dengan teks `futsal` (ring fokus cream)
- [`state-home-mobile-drawer-390x844.png`](./state-home-mobile-drawer-390x844.png) — state drawer navigasi terbuka di 390×844
