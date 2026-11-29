# Stadione Push Retry Playbook — 30 Nov 2026

Jam: 2026-11-30T06:56:12+07:00 (`date -Is`)  
Status: **PLAYBOOK SAJA — PM TIDAK menjalankan push/network/deploy.**  
Konteks CTO: `ssh -T git@github.com` **berhasil** (autentikasi OK), tetapi `git push` menggantung; unit `stad-push2` masih berjalan. Belum ada klaim branch terpush.  
Remote: `git@github.com:taraderifatoni/stadione-v2.git`.  
Bundle: `/home/taradfs/cto/inbox/patches/stadione-p0/` (5 patch + `SHA256SUMS.txt`).

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `cd /home/taradfs/cto/inbox/patches/stadione-p0 && sha256sum -c SHA256SUMS.txt` | **0** | **5 baris OK** (0001–0005); integritas bundle terjaga |
| C2 | `date -Is` | 0 | `2026-11-30T06:56:12+07:00` |

Test: **0**, pass/fail **0/0** (playbook).

## Verifikasi bundle (T1, sudah dijalankan)

```
0001-...-P0-.patch: OK
0002-...-negative-.patch: OK
0003-...-import-co.patch: OK
0004-...-signoff.patch: OK
0005-...-integr.patch: OK
```
`EXIT_SHA_CHECK=0`. Tidak ada patch yang berubah sejak dibuat (`a51e30d`).

## Command push persis (untuk CTO, batas waktu 120 detik)

```bash
timeout 120 git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130 \
  push origin feat/pm/J2/p0-integration-20261130
echo "PUSH_EXIT=$?"
```

- Branch sumber: `feat/pm/J2/p0-integration-20261130`, HEAD lokal **`aa7c78f`**.
- `timeout 120` = batas waktu keras; jangan gunakan `force-push`.
- Jika `PUSH_EXIT=124` (timeout) → **STOP**, jangan ulang-ulang dalam satu checkpoint; catat jam + output.
- Jika `PUSH_EXIT=0` → lanjut ke verifikasi §Post-push.
- Jika `PUSH_EXIT≠0` selain 124 → STOP, catat error, jangan menebak resolusi.

## Cek remote sebelum/sesudah push

```bash
timeout 60 git ls-remote --heads origin feat/pm/J2/p0-integration-20261130
echo "LS_REMOTE_EXIT=$?"
```

- Sebelum push: tidak ada baris / SHA berbeda = branch belum terpush.
- Sesudah push: baris harus menunjukkan **`aa7c78f`** (atau SHA merge yang memuat `aa7c78f` bila CTO memilih merge ke main).
- `ls-remote` menggantung → STOP, jangan klaim terpush.

## STOP criteria

1. `git push` timeout (124) atau menggantung >120 dtk → STOP.
2. `ssh -T git@github.com` gagal lagi → STOP (autentikasi berubah).
3. `ls-remote` tidak mengembalikan SHA expected → STOP, jangan klaim sukses.
4. Ada perubahan kode baru setelah `aa7c78f` → STOP, bundle harus dibuat ulang.
5. Unit `stad-push2` masih berjalan → jangan jalankan push parallel; tunggu/STOP sesuai keputusan CTO.

## Post-push verification (wajib)

| Pemeriksaan | Perintah | Kriteria |
|---|---|---|
| SHA remote | `git ls-remote --heads origin feat/pm/J2/p0-integration-20261130` | `aa7c78f` |
| Bundle masih valid | `sha256sum -c SHA256SUMS.txt` di direktori bundle | 5 OK, exit 0 |
| Test di worktree | `npx tsc --noEmit` + `node --experimental-strip-types --test tests/juara/*.test.ts` | exit 0; 91/91 pass |
| M-17 | — | **JANGAN di-apply** tanpa lampu hijau tertulis |
| Deploy | — | **JANGAN deploy**; gate P0-05 + visual Owner |

## Blocker + pemilik

- Push/network GitHub — **Pemilik: CTO** (unit `stad-push2` masih berjalan).
- P0-05 tanda tangan — **Pemilik: Owner/CTO** (`BUTUH OWNER`).
- Apply M-17 — **Pemilik: CTO/Owner** (lampu hijau tertulis).
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
