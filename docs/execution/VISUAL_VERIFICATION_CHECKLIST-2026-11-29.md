# Checklist Verifikasi Visual UI v0.2.1 — untuk Owner

Jam: 2026-11-29T18:28:41+07:00 (`date -Is`)  
Status: **CHECKLIST SAJA — belum ada capture baru; VISUAL REVIEW PENDING.**  
Acuan wajib: `docs/VISUAL_ACCEPTANCE_STANDARD.md` (mandat Owner, 24 Nov 2026).  
Acuan desain: `docs/juara/design/chatgpt/deliverables/v0.2.1/prototype.html` + `.../screenshots/MANIFEST.md` + `tokens.css`.  
Fakta: root 200; `/juara` 307 → `/juara/login`; UI v0.2.1 belum live; 6 P0 masih Open; JANGAN deploy sampai P0 tutup + verifikasi visual Owner selesai.

## 1. Viewport wajib (dari `docs/VISUAL_ACCEPTANCE_STANDARD.md:19`)

| Kode | Viewport | Fokus |
|---|---|---|
| V1 | 1440×900 | Desktop penuh: rail 72px + 3 panel + inspector 440px |
| V2 | 1024×768 | Laptop sempit: inspector 320px, ribbon 3 kolom |
| V3 | 768×1024 | Tablet portrait: grid 2 kolom, tanpa inspector tetap |
| V4 | 390×844 | Mobile: bottom nav, drawer, satu kolom, tabel scroll lokal |

Tambah 375×812 bila ada perubahan layout mobile sempit (belum di-checklist ini).

## 2. Layar + state yang harus difoto

| # | Layar / route | State yang wajib | V1 | V2 | V3 | V4 | Kriteria lulus (selain kriteria umum §3) |
|---|---|---|---|---|---|---|---|
| S1 | `/juara/login` | initial, error validasi, after-login redirect | ✓ | ✓ | ✓ | ✓ | Brand Electric Volt, tidak ada palet lama `#0d1b2a`/`#0e6b5c`; fokus keyboard terlihat |
| S2 | `/juara` (Ruang Direksi) | loaded, empty (tanpa klub), loading, inspector dibuka/tutup | ✓ | ✓ | ✓ | ✓ | 3 panel + 5 zona hadir bersama; hero decision-first; tidak ada angka rekaan |
| S3 | `/juara/playbooks` | loaded rows, empty, filter/selected row, reload setelah save | ✓ | ✓ | ✓ | ✓ | Arsip hanya untuk OWNER/delegasi aktif; metadata tidak bocor; tabel tidak overflow halaman |
| S4 | `/juara/vision` (Owner Wizard) | langkah 1–5, validasi error, ringkasan, save/reload | ✓ | ✓ | ✓ | ✓ | 5 langkah urut; perubahan tidak menimpa playbook tersimpan; state fokus jelas |
| S5 | Modul rail selain 3 route di atas | state "belum tersedia" (jujur, bukan desain lama) | ✓ | — | — | ✓ | Tidak ada tampilan lama yang disamarakan; label jelas |
| S6 | Drawer mobile / bottom nav | buka/tutup inspector, scroll tabel, state no-access | — | — | — | ✓ | Bottom nav tidak menutupi konten; drawer ESC/tutup berfungsi |

Catatan: S5/S6 adalah jujur terhadap implementasi saat ini; screenshot prototipe v0.2.1 **tidak boleh** dipakai sebagai bukti produksi (`VISUAL_ACCEPTANCE_STANDARD.md:30-31`).

## 3. Kriteria lulus umum (per screenshot)

- Screenshot berasal dari **aplikasi yang berjalan** pada build/commit checkpoint, bukan prototype/gambar lama (`VISUAL_ACCEPTANCE_STANDARD.md:8,30`).
- Metadata lengkap: Checkpoint + commit SHA, environment + URL + build ID, waktu+WIB, browser, viewport, zoom, route, role, dataset, state, langkah reproduksi, acuan desain, deviasi,PM check, review (`VISUAL_ACCEPTANCE_STANDARD.md:44-57`).
- Hierarki, tipografi (Barlow/Barlow Condensed), warna Electric Volt (`--accent:#E5FF38`, `--canvas:#101010`, `--surface:#1B1B1E`), spacing, tabel, navigasi aktif, konsistensi komponen sesuai v0.2.1.
- Tidak ada clipping, overlap, scroll horizontal halaman, sticky header/footer rusak, inspector/drawer rusak, CTA terpotong, teks panjang meledak (`VISUAL_ACCEPTANCE_STANDARD.md:61-66`).
- Accessibility pendukung: keyboard focus terlihat, kontras teks 4.5:1 / non-teks 3:1, reduced motion; gambar saja tidak membuktikan aksesibilitas.
- Akun QA aman berlabel; tidak ada token/password/data pribadi/kontrak riil; masking dicatat (`VISUAL_ACCEPTANCE_STANDARD.md:33-35`).

## 4. Siapa menandatangani

| Langkah | Peran | Tanda tangan / bukti |
|---|---|---|
| Ambil screenshot + isi MANIFEST.md | **PM Stadione** (sesi saya) | commit SHA build, path paket `docs/juara/screenshots/<checkpoint>/`, jam `date -Is` |
| Inspeksi sendiri + perbaiki temuan | **PM Stadione** | catatan "Pemeriksaan PM" di MANIFEST |
| Kirim checkpoint ke reviewer | **PM Stadione** via `scripts/owner-rep/notify.py` (`VISUAL_ACCEPTANCE_STANDARD.md:64-66`) | satu paket baru = satu checkpoint |
| Buka gambar + nilai PASS/temuan | **Owner Representative** | per screenshot: PASS atau temuan konkret, severity, expected vs actual, lokasi (`VISUAL_ACCEPTANCE_STANDARD.md:59,67-70`) |
| Keputusan akhir `VISUALLY ACCEPTED` | **Owner / Owner Representative** | tanda tangan tertulis + jam; hanya reviewer yang menetapkan (`VISUAL_ACCEPTANCE_STANDARD.md:11-14`) |
| Gate deploy | **CTO** | tidak ada deploy tanpa 6 P0 tutup + tanda tangan visual + lampu hijau Owner |

Status default sebelum tanda tangan: **VISUAL REVIEW PENDING**. Critical/high menghalangi penerimaan.

## 5. Urutan eksekusi

1. PM tutup P0-05 → P0-02 → P0-01 → P0-06 → P0-04 → P0-03 (lihat `docs/execution/P0-CLOSURE-EVIDENCE-2026-11-29.md`).
2. PM ambil paket screenshot S1–S6 pada 4 viewport di local/staging; isi MANIFEST.md; commit lokal.
3. PM kirim ke OwnerRep; OwnerRep buka gambar, tandai PASS/temuan.
4. PM perbaiki temuan → paket baru + recapture (kode berubah = bukti lama batal, `VISUAL_ACCEPTANCE_STANDARD.md:58`).
5. Owner/OwnerRep tanda tangan `VISUALLY ACCEPTED` → CTO izinkan `siap-rilis` → lampu hijau Owner → deploy → smoke produksi (`VISUAL_ACCEPTANCE_STANDARD.md:82-85`).

## 6. Blocker + pemilik

- 6 P0 masih Open / NOT-TESTED — Pemilik: PM + JUARA dev lanes; P0-05 sign-off — Pemilik: Owner/CTO.
- Belum ada capture build v0.2.1 yang berjalan (`/juara` masih 307) — Pemilik: PM.
- Tanda tangan visual belum ada — Pemilik: OwnerRep/Owner.
- Deploy dilarang tanpa lampu hijau — Pemilik: CTO/Owner.

Bukti baca-saja checkpoint ini: `grep -n` pada `docs/VISUAL_ACCEPTANCE_STANDARD.md` (output baris 8–85 di atas; exit 0). Test dijalankan: **0**, pass/fail **0/0** (checklist, bukan implementasi).
