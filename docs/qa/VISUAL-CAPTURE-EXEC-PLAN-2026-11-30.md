# Visual Capture Execution Plan — JUARA v0.2.1

Jam: 2026-11-30T05:05:40+07:00 (`date -Is`)  
Status: **RENCANA EKSEKUSI — belum capture, tidak ada PASS, tidak ada tanda tangan.**  
HEAD: `100910b` (docs-only); UI build target `c65272a`.  
Sumber: `docs/qa/VISUAL-CAPTURE-PLAN-2026-11-29.md:26-37` (8 layar), `docs/VISUAL_ACCEPTANCE_STANDARD.md:19,44-54,59-70`, `docs/qa/OWNER-SIGNOFF-PACK-2026-11-29.md`.  
Gate CTO: 6 P0 belum tutup; **JANGAN deploy**.

## Observed commands (baca-saja)

| Command | Exit | Hasil |
|---|---|---|
| `date -Is` | 0 | `2026-11-30T05:05:40+07:00` |
| `git rev-parse --short HEAD` | 0 | `100910b` |
| `agent-browser --help \| grep -iE "viewport\|screenshot\|session"` | **0** | `screenshot [path]`, `viewport <w> <h>`, `--session <name>` tersedia |
| `nl -ba docs/qa/VISUAL-CAPTURE-PLAN-2026-11-29.md \| sed -n '26,38p'` | 0 | 8 layar terverifikasi di baris 30-37 |
| `node --experimental-strip-types --test .../rbac.test.ts .../authz.test.ts .../capabilities.test.ts` (checkpoint sebelumnya) | **0** | 13 pass / 0 fail — bukan bukti visual |

## Prasyarat eksekusi (PM, worktree sendiri, bukan deploy)

1. Jalankan `npm run dev` di worktree PM milik sendiri; URL dasar `http://127.0.0.1:3000`. Jangan menyentuh worktree/engine PM lain.
2. Session browser terisolasi: `SESSION="$(agent-browser session id --scope worktree --prefix juara-v021)"`.
3. Akun QA aman berlabel `DATA CONTOH`; tanpa token/password/data pribadi di artefak.
4. Commit SHA build dicatat di MANIFEST; perubahan kode setelah capture = recapture (`VISUAL_ACCEPTANCE_STANDARD.md:56-57`).

## Command capture (pola, dijalankan PM per layar & viewport)

```bash
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH
cd <worktree PM milik sendiri>
agent-browser --session "$SESSION" open http://127.0.0.1:3000/<route>
agent-browser --session "$SESSION" viewport 1440 900     # atau 1024 768 / 768 1024 / 390 844
agent-browser --session "$SESSION" snapshot -i            # cek state & element ref
# lakukan langkah state (klik/fill/select) lalu re-snapshot setelah setiap perubahan
agent-browser --session "$SESSION" wait --load networkidle
agent-browser --session "$SESSION" screenshot docs/qa/screenshots/v0.2.1-capture/<screen>-<viewport>.png
# full-page tambahan bila perlu:
agent-browser --session "$SESSION" screenshot --full docs/qa/screenshots/v0.2.1-capture/<screen>-<viewport>-full.png
date -Is   # catat waktu tiap capture
```

Setiap command wajib dicatat dengan exit code di log; screenshot tanpa exit code = bukti tidak lengkap.

## 8 layar × viewport × state

| # | Layar / route | Viewport | State | Path screenshot target |
|---|---|---|---|---|
| 1 | `/juara/login` | 1440,1024,768,390 | initial, error validasi, fokus | `.../login-<vp>.png` |
| 2 | `/juara/signup` | 1440,1024,768,390 | initial, error, fokus | `.../signup-<vp>.png` |
| 3 | `/juara` | 1440,1024,768,390 | loaded QA, empty, loading | `.../rd-<vp>.png` |
| 4 | `/juara` inspector | 1440,1024,390 | dibuka, ditutup, selected row | `.../inspector-<vp>.png` |
| 5 | `/juara/vision` | 1440,1024,768,390 | langkah 1–5, validasi, save/reload | `.../vision-<vp>.png` |
| 6 | `/juara/playbooks` | 1440,1024,768,390 | empty, loaded, filter, reload | `.../playbooks-<vp>.png` |
| 7 | `/juara/inbox` | 1440,390 | belum tersedia / no-access | `.../unavailable-<vp>.png` |
| 8 | `/juara` mobile nav | 390 | drawer, bottom nav, no-access | `.../mobilenav-390.png` |

Kriteria lulus per screenshot di `VISUAL-CAPTURE-PLAN-2026-11-29.md:30-37` + `VISUAL_ACCEPTANCE_STANDARD.md:61-70`: Electric Volt tanpa palet lama, tidak ada clipping/overlap/scroll horizontal, focus/kontras, metadata lengkap (`:44-54`). Screenshot prototipe dilarang (`:30-31`).

## Jam & penanda tangan

- Jam capture: `date -Is` mesin, dicatat per file di `docs/qa/screenshots/v0.2.1-capture/MANIFEST.md` (field `Capture` — `VISUAL_ACCEPTANCE_STANDARD.md:48`).
- PM: ambil + isi MANIFEST dengan `Review: Pending` + self-check; **PM tidak menandatangani sebagai reviewer**.
- Kirim paket via `scripts/owner-rep/notify.py` (`VISUAL_ACCEPTANCE_STANDARD.md:64-66`).
- **Owner/OwnerRep**: buka gambar, tulis `PASS | <file> | <date -Is> | <reviewer>` atau temuan konkret per screenshot (`:69-70`); tanda tangan akhir `VISUALLY ACCEPTED — <reviewer> — <date -Is> — build <SHA>`.
- CTO: gate deploy terpisah; 6 P0 harus tutup + tanda tangan + lampu hijau Owner.

## What-if gagal

| Kondisi | Tindakan | Status |
|---|---|---|
| Temuan critical/high | PM perbaiki, recapture layar terdampak, MANIFEST paket baru | `CHANGES REQUIRED` |
| Kode UI berubah setelah capture | Recapture layar terdampak (`:56-57`) | bukti lama batal |
| Screenshot prototipe/lama | Tolak paket, capture ulang dari app berjalan | `CHANGES REQUIRED` |
| exit code capture ≠ 0 / file kosong | Ulangi command, catat exit code ke-2 | `NOT-TESTED` |
| Reviewer belum membuka gambar | Tidak ada tanda tangan; **jangan deploy** | `VISUAL REVIEW PENDING` |
| Deviasi desain disengaja | Keputusan tertulis reviewer (`:71`) | `BUTUH OWNER` |
| Visual PASS tapi 6 P0 Open | Visual diterima ≠ gate rilis; CTO tahan deploy | `BUTUH OWNER/CTO` |

## Blocker + pemilik

- Belum ada capture — Pemilik: PM (worktree sendiri, model gratis).
- 6 P0 Open/NOT-TESTED — Pemilik: PM/dev lanes; P0-05 sign-off — Pemilik: Owner/CTO.
- Tanda tangan — Pemilik: Owner/OwnerRep; gate deploy — Pemilik: CTO/Owner.
