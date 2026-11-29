# Owner Visual Sign-off Pack — JUARA v0.2.1

Jam: 2026-11-29T20:12:45+07:00 (`date -Is`)  
Status: **VISUAL REVIEW PENDING — tidak ada tanda tangan, tidak ada capture build, tidak ada klaim lulus.**  
HEAD: `6c6e351` (docs-only; UI build tetap `c65272a`).  
Acuan: `docs/VISUAL_ACCEPTANCE_STANDARD.md:8-15,19,30-31,44-57,59-71`; `docs/qa/VISUAL-CAPTURE-PLAN-2026-11-29.md:8 layar kunci`; `docs/execution/P0-CLOSURE-EVIDENCE-2026-11-29.md` (6 P0 Open).

## Observed commands (baca-saja)

| Command | Exit | Hasil |
|---|---|---|
| `grep -rn "VISUALLY ACCEPTED\|tanda tangan\|reviewer" docs/VISUAL_ACCEPTANCE_STANDARD.md` | **0** | `:13` PENDING, `:14` CHANGES REQUIRED, `:15` hanya reviewer menetapkan ACCEPTED, `:54` field review, `:71` deviasi butuh keputusan tertulis |
| `grep -n "8 layar kunci\|^1. PM:" docs/qa/VISUAL-CAPTURE-PLAN-2026-11-29.md` | **0** | baris 26 dan 50 |
| `ls scripts/owner-rep/notify.py` | **0** | penjelasan checkpoint tersedia |
| `git rev-parse --short HEAD` | 0 | `6c6e351` |

Test dijalankan: **0**, pass/fail **0/0** (paket prosedur tanda tangan).

## 8 layar untuk tanda tangan (sumber: capture plan)

| # | Layar / route | State minimum | Viewport |
|---|---|---|---|
| 1 | `/juara/login` | initial, error validasi, fokus keyboard | 1440, 1024, 768, 390 |
| 2 | `/juara/signup` | initial, error, fokus | 1440, 1024, 768, 390 |
| 3 | `/juara` Ruang Direksi | loaded QA, empty, loading | 1440, 1024, 768, 390 |
| 4 | `/juara` inspector | dibuka, ditutup, selected row, master tetap | 1440, 1024, 390 |
| 5 | `/juara/vision` | langkah 1–5, validasi, ringkasan, save/reload | 1440, 1024, 768, 390 |
| 6 | `/juara/playbooks` | empty, loaded rows, filter, reload | 1440, 1024, 768, 390 |
| 7 | `/juara/inbox` | state "belum tersedia" (jujur) | 1440, 390 |
| 8 | `/juara` mobile nav | drawer, bottom nav, no-access | 390 |

Screenshot prototipe `docs/juara/design/chatgpt/deliverables/v0.2.1/screenshots/*.png` **DILARANG** jadi bukti tanda tangan (`VISUAL_ACCEPTANCE_STANDARD.md:30-31`).

## Kriteria lulus per screenshot (ringkas)

- Screenshot dari **app berjalan** pada build `c65272a`, bukan prototype/lama; metadata lengkap (checkpoint+SHA, env+URL+build ID, waktu WIB, browser, viewport, zoom, route/role/dataset/state, repro, acuan, deviasi, PM check) — `:44-57`.
- Sesuai desain v0.2.1: Electric Volt (`#E5FF38`, `#101010`, `#1B1B1E`), Barlow, 3 panel/5 zona, rail 72px, inspector 440/320/drawer.
- Tidak ada clipping, overlap, scroll horizontal halaman, sticky rusak, CTA terpotong; fokus keyboard + kontras 4.5:1/3:1; akun QA berlabel `DATA CONTOH`, tanpa token/data pribadi.
- Reviewer membuka gambar aktual, mencatat **PASS** atau temuan konkret (severity, expected vs actual, lokasi, bukti dibuka) — `:59-70`. Critical/high menghalangi.

## Cara Owner menandatangani

1. PM selesaikan capture → isi `docs/qa/screenshots/v0.2.1-capture/MANIFEST.md` → kolom **Review = Pending**, reviewer belum diisi → commit lokal.
2. PM kirim satu paket ke OwnerRep via `scripts/owner-rep/notify.py` (satu paket baru = satu checkpoint; `:64-66`). PM **tidak** menulis `accepted` atas nama reviewer.
3. Owner/OwnerRep buka setiap PNG, bandingkan ke prototype.html + `docs/juara/OWNER_REP_TECHNICAL_PLAN.md`, lalu tulis di MANIFEST per layar:
   `PASS | <nama file> | <jam date -Is> | <reviewer>` atau `TEMUAN | severity | expected vs actual | lokasi | <jam> | <reviewer>`.
4. Jika semua PASS dan tidak ada critical/high, Owner/OwnerRep tulis baris penutup:
   `VISUALLY ACCEPTED — <reviewer> — <date -Is> — build <SHA> — paket <path MANIFEST.md>`.
   Hanya reviewer yang menetapkan status ini (`:14-15`); tanda tangan tanpa gambar yang dibuka = tidak sah.
5. CTO mencatat keputusan gate terpisah; deploy tetap butuh 6 P0 tutup + lampu hijau Owner.

## What-if bila gagal

| Kondisi | Tindakan | Status |
|---|---|---|
| Ada temuan critical/high | PM perbaiki, **recapture** layar terdampak, MANIFEST paket baru; tanda tangan lama batal | `CHANGES REQUIRED` |
| Kode berubah setelah capture | Recapture semua layar yang terdampak (`:58`) | bukti lama batal |
| Screenshot berasal prototipe/lama | Tolak paket; PM capture ulang dari app berjalan | `CHANGES REQUIRED` |
| Metadata tidak lengkap | Tolak paket; PM lengkapi MANIFEST | `CHANGES REQUIRED` |
| Reviewer tidak sempat membuka gambar | Tidak ada tanda tangan; tetap `VISUAL REVIEW PENDING`, **jangan deploy** | `VISUAL REVIEW PENDING` |
| Deviasi desain disengaja | Butuh keputusan reviewer tertulis (`:71`) | `BUTUH OWNER` |
| 6 P0 belum tutup meski visual PASS | Visual diterima ≠ gate deploy; CTO tahan deploy | `BUTUH OWNER/CTO` |

## Blocker + pemilik

- Tidak ada capture build v0.2.1 — Pemilik: PM (worktree sendiri, model gratis).
- Tanda tangan Owner belum ada — Pemilik: Owner/OwnerRep.
- 6 P0 Open/NOT-TESTED — Pemilik: PM/dev lanes; P0-05 sign-off — Pemilik: Owner/CTO.
- Gate deploy **TIDAK DEPLOY** — Pemilik: CTO/Owner.
