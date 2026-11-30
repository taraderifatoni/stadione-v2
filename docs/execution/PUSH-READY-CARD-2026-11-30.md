# Push-Ready Card — Stadione P0 Code-Only

Jam: 2026-11-30T08:22:10+07:00 (`date -Is`)  
Status: **SIAP PUSH SATU KALI, tapi BELUM ada lampu hijau Owner/CTO. PM TIDAK push.**  
Branch: `fix/p0-juara-code-only-20261130` · Worktree: `/home/taradfs/.local/share/opencode/worktree/bcc306/p0-code-only-send` · HEAD: **`6fd2829`**.  
Remote: `git@github.com:taraderifatoni/stadione-v2.git`.

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `date -Is` | 0 | `2026-11-30T08:22:10+07:00` |
| C2 | `git rev-parse --short HEAD` (main) | 0 | `b4c681d` |
| C3 | `git -C <send> rev-parse --short HEAD` | 0 | `6fd2829` |
| C4 | `git -C <integration> rev-parse --short HEAD` | 0 | `cd64ce3` (bukti S1; kode tetap `aa7c78f`) |
| C5 | `git diff --stat 6fd2829 aa7c78f -- src tests database` | 0 | **kosong** (0 baris) |
| C6 | `git diff --name-status 6fd2829 aa7c78f -- src tests database` | 0 | **kosong** (0 file) |
| C7 | `git diff --quiet 6fd2829 aa7c78f -- src tests database; echo $?` | 0 | `QUIT_EXIT=0` — identik |
| C8 | `git diff --name-status 6fd2829 aa7c78f` | 0 | hanya 4 file `docs/` di `aa7c78f` |
| C9 | subtree `src`/`tests`/`database` (`git rev-parse <commit>:<path>`) | 0 | hashIdentik: src `f787ad83…`, tests `971d159c…`, database `cf1c6d85…` |
| C10 | T1 (sebelumnya) | 0 | bundle 3/3 apply, **91/91 pass, fail 0**, tsc 0 |

## Kesimpulan kesetaraan

`6fd2829` (code-only) **identik** dengan `aa7c78f` (integrasi penuh) untuk path **`src/`**, **`tests/`**, **`database/`** — stat kosong, name-status kosong, `git diff --quiet` exit 0, subtree hash sama persis. Perbedaan satu-satunya: `aa7c78f` memuat 4 dokumen tambahan (`P0-02-IMPLEMENTATION`, `P0-04-IMPLEMENTATION`, `P0-05-SIGNOFF-PACK`, `P0-INTEGRATION-EVIDENCE`). Tidak ada perbedaan kode, test, atau migrasi.

## Kartu push (perintah persis, untuk CTO)

```bash
# 1. Pastikan worktree bersih & commit benar
git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-code-only-send status --short
git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-code-only-send rev-parse HEAD
# ekspektasi: kosong; 6fd2829...

# 2. Cek remote sebelum push (bukan push buta)
timeout 60 git ls-remote --heads origin fix/p0-juara-code-only-20261130
echo "LS_EXIT=$?"

# 3. Push SATU KALI setelah lampu hijau tertulis
timeout 900 git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-code-only-send \
  push origin fix/p0-juara-code-only-20261130
echo "PUSH_EXIT=$?"

# 4. Verifikasi remote SHA
timeout 60 git ls-remote --heads origin fix/p0-juara-code-only-20261130
echo "VERIFY_EXIT=$?"
# ekspektasi: 6fd2829... (atau SHA merge yang memuatnya)
```

**Dilarang:** `--force`, push ke `main`, push ulang buta, deploy, apply M-17, uang/kredensial baru.

## Kriteria STOP

1. Belum ada jawaban Owner/CTO tertulis untuk opsi (a)/(b)/(c) → **STOP**.
2. `git status --short` tidak kosong atau HEAD bukan `6fd2829…` → **STOP**.
3. `ls-remote` sebelum push gagal / mengembalikan SHA yang tidak dijelaskan → **STOP**.
4. `PUSH_EXIT=124` (timeout) atau ` Failed with result 'timeout'` → **STOP**, jangan ulang cepat.
5. `pre-receive hook declined` **lagi** pada bundle kode-saja → **STOP**; ini branch protection murni, pindah ke opsi (b) PR UI atau (c) bundle.
6. Remote SHA setelah push bukan `6fd2829…` (atau merge yang memuatnya) → **STOP**, jangan klaim terpush.
7. Test/tsc di remote gagal → **STOP**; jangan lanjut gate.

## Bukti yang harus dikirim CTO setelah push

- `date -Is`, `git status --short`, `git rev-parse HEAD` sebelum push.
- Output `ls-remote` sebelum & sesudah, `LS_EXIT`/`VERIFY_EXIT`.
- `timeout 900 ... push` + `PUSH_EXIT` (log journal bila gagal).
- Hash remote `6fd2829…` + hasil `npx tsc --noEmit` (0) + `tests/juara/*.test.ts` (91/91, fail 0).

## Blocker + pemilik

- Lampu hijau / opsi Owner — **Pemilik: Owner/CTO**.
- Push & verifikasi remote — **Pemilik: CTO**.
- Hook repo — **Pemilik: Owner/admin repo**.
- P0-05 tanda tangan — **Pemilik: Owner/CTO**.
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
