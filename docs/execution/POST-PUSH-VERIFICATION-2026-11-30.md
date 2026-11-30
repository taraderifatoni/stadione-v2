# Post-Push Verification — Stadione P0 Code-Only (30 Nov 2026)

Jam: 2026-11-30T08:24:50+07:00 (`date -Is`)  
Status: **PROSEDUR VERIFIKASI PASCA-PUSH — belum dijalankan karena push belum terjadi.**  
Target: commit **`6fd2829`** di branch `fix/p0-juara-code-only-20261130` (atau SHA merge yang memuatnya).  
Remote: `git@github.com:taraderifatoni/stadione-v2.git`.

## Observed commands + exit code (bukti sebelum push)

| Command | Exit | Hasil |
|---|---|---|
| `date -Is` | 0 | `2026-11-30T08:24:50+07:00` |
| `git -C <send> rev-parse HEAD` | 0 | `6fd2829` |
| `git diff --name-status 8ae519e 6fd2829` | 0 | 12 file, 0 `docs/` |
| `node --experimental-strip-types --test tests/juara/*.test.ts` (T1, 08:16) | **0** | **91/91 pass, 0 fail** |
| `npx tsc --noEmit --pretty false` (T1, 08:16) | **0** | tanpa output |
| `git diff --quiet 6fd2829 aa7c78f -- src tests database` | 0 | kode identik |

## Verification runbook (jalankan SETELAH push/merge oleh CTO)

```bash
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH
cd /home/taradfs/.local/share/opencode/worktree/bcc306/p0-code-only-send

# V1 — SHA lokal & worktree
git status --short                     # ekspektasi: kosong
git rev-parse HEAD                     # ekspektasi: 6fd2829...
echo "V1_EXIT=$?"

# V2 — SHA remote (branch atau main setelah merge)
timeout 60 git ls-remote --heads origin fix/p0-juara-code-only-20261130
echo "V2_EXIT=$?"
# ekspektasi: 6fd2829... (atau SHA merge yang memuat 6fd2829)

# V3 — fetch read-only lalu cek commit-object
git fetch origin fix/p0-juara-code-only-20261130
git cat-file -t 6fd2829                # ekspektasi: commit
echo "V3_EXIT=$?"

# V4 — 0 path docs pada perubahan kode
git diff --name-only 8ae519e 6fd2829 | grep -c '^docs/'
# ekspektasi: 0 (grep exit 1 = 0 match; catat sebagai NOL, bukan failure)
echo "V4_COUNT_EXIT=$?"

# V5 — test + typecheck
node --experimental-strip-types --test tests/juara/*.test.ts
echo "V5_EXIT=$?"                       # ekspektasi 0
npx tsc --noEmit --pretty false
echo "V5_TSC_EXIT=$?"                   # ekspektasi 0

# V6 — jam bukti
date -Is
```

## Expected results (kriteria lulus)

| Item | Ekspektasi |
|---|---|
| Worktree | bersih, HEAD `6fd2829` |
| Remote SHA | `6fd2829` atau merge yang memuatnya |
| Commit object | `commit` |
| Path `docs/` | **0** (12 file kode: `src/`, `database/`, `tests/`) |
| Test | **91 tests / 91 pass / 0 fail**, exit 0 |
| tsc | exit 0 |
| Bukti | `date -Is`, exit code per langkah, output `ls-remote` disimpan |

## Kriteria STOP

1. Push/merge belum terjadi → **STOP**; jangan jalankan V2–V5.
2. `git status` tidak kosong / HEAD bukan `6fd2829` → **STOP**.
3. Remote SHA tidak ditemukan atau bukan `6fd2829`/merge yang memuatnya → **STOP**, jangan klaim terpush.
4. `git cat-file -t` bukan `commit` → **STOP**.
5. Ada path `docs/` pada diff → **STOP**, bundle salah.
6. Test fail > 0 atau exit ≠ 0; tsc exit ≠ 0 → **STOP**, jalanin gate.
7. M-17 di-apply tanpa lampu hijau → **STOP**; deploy tanpa tanda tangan Owner → **STOP**.

## Bukti yang harus dikirim CTO

- `date -Is` awal/akhir, `V1_EXIT`–`V5_TSC_EXIT`, output `git ls-remote`, `git rev-parse HEAD`.
- Angka `tests/pass/fail`, `docs_count=0`, SHA remote, path dokumen bukti.

## Blocker + pemilik

- Push/merge & eksekusi verifikasi — **CTO**.
- P0-05 tanda tangan — **Owner/CTO**.
- Capture + tanda tangan visual — **PM** + **OwnerRep/Owner**.
- Apply M-17 — **CTO/Owner**; gate deploy — **CTO/Owner**, **TIDAK DEPLOY**.
