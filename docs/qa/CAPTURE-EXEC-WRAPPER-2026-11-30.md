# Capture Execution Wrapper — 8 layar × 390/768/1024/1440

Jam: 2026-11-30T06:37:39+07:00 (`date -Is`)  
Status: **WRAPPER / RENCANA — belum ada capture, belum ada PASS, belum ada tanda tangan.**  
Target: `docs/qa/screenshots/v0.2.1-capture/` + `MANIFEST.md` + `INDEX.md` (sha256 per file).  
Sumber: `docs/qa/VISUAL-CAPTURE-EXEC-PLAN-2026-11-30.md:26-57`, `docs/VISUAL_ACCEPTANCE_STANDARD.md:19,44-54,59-70`, `docs/qa/OWNER-SIGNOFF-PACK-2026-11-29.md`.  
Gate: **JANGAN deploy** — P0-05 `BUTUH OWNER`, capture belum ada.

## Observed commands (baca-saja)

| Command | Exit | Hasil |
|---|---|---|
| `date -Is` | 0 | `2026-11-30T06:37:39+07:00` |
| `git rev-parse --short HEAD` | 0 | `cf760e5` |
| `grep -n "agent-browser\|viewport\|screenshot" docs/qa/VISUAL-CAPTURE-EXEC-PLAN-2026-11-30.md` | 0 | baris 15-16, 31-38 (command tersedia) |
| `agent-browser --help \| grep -iE "viewport\|screenshot\|session"` (sebelumnya) | 0 | `screenshot [path]`, `viewport <w> <h>`, `--session` tersedia |

Test: **0**, pass/fail **0/0** (wrapper).

## Prasyarat

1. PM jalankan `npm run dev` di worktree PM milik sendiri (bukan repo utama 265 dirty, bukan worktree PM lain). URL `http://127.0.0.1:3000`.
2. Session: `SESSION="$(agent-browser session id --scope worktree --prefix juara-v021)"`.
3. Akun QA berlabel `DATA CONTOH`; tanpa token/password/data pribadi/kontrak riil di artefak.
4. Build/commit dicatat di MANIFEST; kode UI berubah setelah capture = recapture (`VISUAL_ACCEPTANCE_STANDARD.md:56-57`).

## File names (8 layar × 4 viewport = 32 file)

| # | Route | Nama file (`<screen>-<vp>.png`) |
|---|---|---|
| 1 | `/juara/login` | `login-1440.png`, `login-1024.png`, `login-768.png`, `login-390.png` |
| 2 | `/juara/signup` | `signup-1440.png`, `signup-1024.png`, `signup-768.png`, `signup-390.png` |
| 3 | `/juara` | `rd-1440.png`, `rd-1024.png`, `rd-768.png`, `rd-390.png` |
| 4 | `/juara` inspector | `inspector-1440.png`, `inspector-1024.png`, `inspector-390.png` (V3 N/A: layout tablet tanpa inspector tetap) |
| 5 | `/juara/vision` | `vision-1440.png`, `vision-1024.png`, `vision-768.png`, `vision-390.png` |
| 6 | `/juara/playbooks` | `playbooks-1440.png`, `playbooks-1024.png`, `playbooks-768.png`, `playbooks-390.png` |
| 7 | `/juara/inbox` | `unavailable-1440.png`, `unavailable-390.png` (V2/V3 N/A: state jujur sama) |
| 8 | `/juara` mobile nav | `mobilenav-390.png` |

Viewport: `1440 900`, `1024 768`, `768 1024`, `390 844` (`VISUAL_ACCEPTANCE_STANDARD.md:19`). State per layar: lihat `VISUAL-CAPTURE-EXEC-PLAN-2026-11-30.md:46-55`.

## Wrapper command (jalankan per baris file di atas)

```bash
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH
SESSION="$(agent-browser session id --scope worktree --prefix juara-v021)"
DIR=/home/taradfs/stadione-v2/docs/qa/screenshots/v0.2.1-capture
mkdir -p "$DIR"
# <route>, <w>, <h>, <state_step> diambil dari tabel di atas
agent-browser --session "$SESSION" open "http://127.0.0.1:3000/<route>"
agent-browser --session "$SESSION" viewport <w> <h>
agent-browser --session "$SESSION" snapshot -i
# lakukan <state_step> (klik/fill/select), re-snapshot setelah tiap perubahan
agent-browser --session "$SESSION" wait --load networkidle
agent-browser --session "$SESSION" screenshot "$DIR/<screen>-<vp>.png"
echo "$(date -Is) EXIT=$? $DIR/<screen>-<vp>.png" >> /tmp/opencode/capture-exit.log
# opsional full-page: agent-browser --session "$SESSION" screenshot --full "$DIR/<screen>-<vp>-full.png"
```

Setiap command + exit code wajib dicatat; screenshot tanpa exit log = bukti tidak lengkap.

## MANIFEST + sha256

```bash
cd /home/taradfs/stadione-v2
sha256sum docs/qa/screenshots/v0.2.1-capture/*.png > docs/qa/screenshots/v0.2.1-capture/SHA256SUMS.txt
sha256sum docs/qa/screenshots/v0.2.1-capture/MANIFEST.md docs/qa/screenshots/v0.2.1-capture/SHA256SUMS.txt \
  > docs/qa/screenshots/v0.2.1-capture/INDEX.sha256
date -Is
```

MANIFEST wajib berisi field `Checkpoint+SHA build`, `Lingkungan/URL/build ID`, `Capture time+WIB/browser/viewport/zoom`, `Konteks route/role/dataset/state/repro`, `Acuan`, `Bukti link`, `Deviasi`, `Pemeriksaan PM`, `Review=Pending` (`VISUAL_ACCEPTANCE_STANDARD.md:44-54`). File `INDEX.sha256` adalah bukti integritas, **bukan** bukti visual lulus.

## Kriteria lulus (untuk reviewer, belum dinilai)

- Screenshot dari app berjalan pada build checkpoint, bukan prototype/gambar lama (`VISUAL_ACCEPTANCE_STANDARD.md:30-31`).
- Electric Volt (`#E5FF38`, `#101010`, `#1B1B1E`), Barlow, 3 panel/5 zona, rail 72px, inspector 440/320/drawer; tidak ada palet lama.
- Tidak ada clipping, overlap, scroll horizontal halaman, sticky rusak, CTA terpotong; fokus keyboard + kontras 4.5:1/3:1.
- Metadata lengkap + akun QA berlabel, tanpa data pribadi/token.
- Owner/OwnerRep membuka gambar, menulis `PASS | file | date -Is | reviewer` per layar; default **`VISUAL REVIEW PENDING`**.

## Blocker + pemilik

- Capture belum ada — Pemilik: PM (worktree sendiri, model gratis).
- P0-05 tanda tangan — Pemilik: Owner/CTO (`BUTUH OWNER`).
- Review/tanda tangan visual — Pemilik: OwnerRep/Owner.
- Gate deploy — Pemilik: CTO/Owner; **TIDAK DEPLOY**.
