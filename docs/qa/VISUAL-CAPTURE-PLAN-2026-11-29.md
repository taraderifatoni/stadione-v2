# Visual Capture Plan — JUARA v0.2.1 (8 layar kunci × 4 viewport)

Jam: 2026-11-29T19:38:16+07:00 (`date -Is`)  
Status: **RENCANA CAPTURE — belum ada screenshot build v0.2.1 yang diambil.**  
Acuan: `docs/VISUAL_ACCEPTANCE_STANDARD.md:8-13,19,30-31,44-57` (wajib).  
Desain: `docs/juara/design/chatgpt/deliverables/v0.2.1/prototype.html` + `.../screenshots/MANIFEST.md`.  
Build/target: main `c65272a` (merge desain v0.2.1 Electric Volt); docs-only commit berikutnya (`a176b0b` → `9ede3d3`) tidak mengubah UI. HEAD saat rencana: `9ede3d3`.

## Observed commands (read-only)

| Command | Exit | Hasil |
|---|---|---|
| `curl -s -o /dev/null -w "%{http_code}" --max-time 8 https://stadione.pro/juara` | **0** | HTTP **307** → `/juara/login` (UI v0.2.1 belum live) |
| `curl -s -o /dev/null -w "%{http_code}" --max-time 8 https://stadione.pro/` | **28** | timeout 8 dtk (tidak bisa diverifikasi dari sesi ini; klaim CTO root 200 dicatat sebagai fakta CTO, bukan hasil saya) |
| `grep -n '"dev"' package.json` | 0 | baris 6: `next dev` (default `http://127.0.0.1:3000`) |
| `grep -rn "export default" src/app/juara/.../page.tsx` | 0 | route nyata: `/juara` (:22), `/juara/vision` (:4), `/juara/playbooks` (:18), `/juara/login` (:9), `/juara/signup` (:10) |

Test dijalankan: **0**, pass/fail **0/0** (rencana capture).

## Viewport & URL dasar

- 1440×900 (V1), 1024×768 (V2), 768×1024 (V3), 390×844 (V4).
- URL lokal: `http://127.0.0.1:3000/...` (jalankan `npm run dev` di worktree PM milik sendiri; **bukan deploy**). Staging/QA bila tersedia: `https://stadione.pro/...` — saat ini `/juara` masih 307, jadi capture produksi **DITUNDA**.
- Target path: `docs/qa/screenshots/v0.2.1-capture/<screen>-<viewport>.png` + `MANIFEST.md`.

## 8 layar kunci

| # | Layar | URL | State yang dicapture | Kriteria lulus |
|---|---|---|---|---|
| 1 | Login | `/juara/login` | initial, focus keyboard, error validasi, redirect setelah login | Electric Volt (tanpa `#0d1b2a`/`#0e6b5c`), tombol/CTA tidak terpotong, error terbaca, fokus terlihat |
| 2 | Signup | `/juara/signup` | initial, error validasi, focus | Konsisten dengan login; tidak ada data pribadi riil di fixture |
| 3 | Ruang Direksi | `/juara` | loaded (klub QA), empty (tanpa klub), loading | 3 panel + 5 zona hadir bersama; hero decision-first; tidak ada angka rekaan; rail 72px |
| 4 | Inspector / detail | `/juara` | inspector dibuka, ditutup; selected row; scroll master tidak ikut berpindah | Inspector 440px (V1), 320px (V2), drawer (V4); close berfungsi |
| 5 | Owner Vision Wizard | `/juara/vision` | langkah 1–5, validasi error, ringkasan, save/reload | 5 langkah urut; versi tersimpan tidak tertimpa; CTA jelas |
| 6 | Playbook arsip | `/juara/playbooks` | empty, loaded rows, filter, selected/reload | Hanya OWNER/delegasi aktif; metadata tidak bocor; tabel overflow lokal di mobile |
| 7 | Modul belum tersedia | `/juara/inbox` (rail) | no-access / belum tersedia | Jujur: tidak menampilkan desain lama; pesan jelas; tidak 404 yang membingungkan |
| 8 | Mobile nav & drawer | `/juara` (V4) | bottom nav, drawer, state no-access | Bottom nav tidak menutupi konten; drawer ESC/tutup; tabel scroll lokal |

Catatan: layar 7-8 adalah state implementasi saat ini, bukan modul penuh v0.2.1. Screenshot prototipe (`.../v0.2.1/screenshots/*.png`) **DILARANG** dipakai sebagai bukti capture (`VISUAL_ACCEPTANCE_STANDARD.md:30-31`). Modul prototipe lain (travel, vault-audit, finances-treasury, coord) belum punya route implementasi → **NOT-TESTED**, bukan dikarang URL-nya.

## Kriteria lulus umum per screenshot

- Screenshot dari app berjalan pada build `c65272a` + SHA dicatat di MANIFEST; viewport/zoom/browser/waktu WIB/route/role/dataset/state/langkah reproduksi lengkap (`VISUAL_ACCEPTANCE_STANDARD.md:44-57`).
- Tipografi Barlow/Barlow Condensed, `--accent:#E5FF38`, `--canvas:#101010`, `--surface:#1B1B1E`; tidak ada palet lama.
- Tidak ada clipping, overlap, scroll horizontal halaman, sticky header/footer rusak, CTA terpotong, teks panjang meledak.
- Keyboard focus terlihat, kontras 4.5:1 / 3:1, reduced motion; akun QA berlabel `DATA CONTOH`, tanpa token/password/data riil.

## Urutan & tanda tangan

1. PM: jalankan `npm run dev` di worktree sendiri → capture 8 layar × 4 viewport → isi `MANIFEST.md` → commit lokal.
2. PM: self-inspect, perbaiki temuan, kirim satu paket ke OwnerRep via `scripts/owner-rep/notify.py` (`VISUAL_ACCEPTANCE_STANDARD.md:64-66`).
3. OwnerRep: buka gambar, tandai PASS/temuan per screenshot (`VISUAL_ACCEPTANCE_STANDARD.md:67-70`).
4. Owner/OwnerRep: tanda tangan `VISUALLY ACCEPTED`. Default: **VISUAL REVIEW PENDING**; critical/high menghalangi.
5. CTO: gate deploy tetap **TIDAK DEPLOY** sampai 6 P0 tutup + tanda tangan visual + lampu hijau Owner.

## Blocker + pemilik

- Build v0.2.1 belum live (`/juara` 307) dan belum ada capture — Pemilik: PM (worktree sendiri, model gratis).
- 6 P0 Open/NOT-TESTED — Pemilik: PM/dev lane; P0-05 sign-off — Pemilik: Owner/CTO.
- Tanda tangan visual — Pemilik: OwnerRep/Owner; gate deploy — Pemilik: CTO/Owner.
