# Stadione Push Rejection Evidence — 30 Nov 2026

Jam: 2026-11-30T07:03:05+07:00 (`date -Is`)  
Status: **PUSH DITOLAK OLEH SERVER REMOTE — bukan timeout, bukan kode, bukan secret di diff.** PM tidak mengulang push, tidak force, tidak push ke `main`.  
Remote: `git@github.com:taraderifatoni/stadione-v2.git`; branch `feat/pm/J2/p0-integration-20261130`, HEAD lokal `aa7c78f`.

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `date -Is` | 0 | `2026-11-30T07:03:05+07:00` |
| C2 | `git rev-parse --short HEAD` (main) | 0 | `e830557` |
| C3 | `journalctl --user -u stad-push3 --no-pager -n 25 \| grep -iE "reject\|pre-receive\|exit\|timeout\|status"` | 0 | baris rejection persis (di bawah) |
| C4 | `git diff 8ae519e..aa7c78f > /tmp/opencode/p0-range.diff; grep -cE 'ghp_\|eyJ\|AKIA' ...` | **1** | **0 match** (grepping tidak menemukan secret) |
| C5 | `wc -c /tmp/opencode/p0-range.diff` | 0 | **45.094 byte** total diff |
| C6 | `git rev-list --objects 8ae519e..aa7c78f \| … sort -rn \| head -4` | 0 | objek terbesar **5.857 byte** (`vision/draft/route.ts`) |
| C7 | `git count-objects -vH` (sebelumnya, worktree integrasi) | 0 | 870 loose / 1,29 GiB — relevan untuk timeout lama, **bukan** rejection sekarang |

Test: **0**, pass/fail **0/0** (dokumen bukti).

## Baris rejection persis (journal `stad-push3`)

```
Nov 30 07:01:48 TARADFS26 bash[9356]: remote: pre-receive hook declined
Nov 30 07:01:48 TARADFS26 bash[9356]:  ! [remote rejected] feat/pm/J2/p0-integration-20261130 -> feat/pm/J2/p0-integration-20261130 (pre-receive hook declined)
Nov 30 07:01:48 TARADFS26 systemd[524]: stad-push3.service: Main process exited, code=exited, status=1/FAILURE
Nov 30 07:01:48 TARADFS26 systemd[524]: stad-push3.service: Failed with result 'exit-code'.
```

Push **sampai ke server** (bukan timeout lagi), lalu ditolak hook `pre-receive`, exit **1**.

## Hasil cek penunjang (CTO + verifikasi lokal)

- Ukuran objek terbesar dalam rentang push: **5.857 byte** (C6); total diff 45.094 byte (C5) → bukan masalah ukuran/objek besar.
- Scan secret di diff: `ghp_`/JWT `eyJ`/`AKIA` → **0 match** (C4 exit 1 dari `grep -c` karena tidak ada). Tidak ada secret di diff.
- API branch protection memerlukan auth → **401** (fakta CTO). Tidak bisa dibuka dari sesi PM tanpa kredensial/izin.
- SSH auth `git@github.com` sukses (fakta CTO), jadi bukan masalah hak koneksi.
-Timeout sebelumnya (`stad-push`, `stad-push2`, 870 loose objects/1,29 GiB) adalah masalah lama; pada `stad-push3` sudah tidak timeout.

## Kesimpulan

**Hook server / aturan repo (branch protection atau pre-receive hook), bukan jaringan dan bukan kode.** Kode P0 sudah terverifikasi 91/91 pass + tsc exit 0; bundle patch 5/5 `sha256sum -c OK`. Penolakan terjadi di server setelah transfer, jadi mengulang push buta tidak membantu.

## 3 opsi keputusan (untuk Owner/admin repo)

| Opsi | Tindakan | Pemilik | Catatan |
|---|---|---|---|
| (a) Admin repo mengizinkan branch | Admin menonaktifkan/menyesuaikan branch protection atau pre-receive rule untuk `feat/pm/J2/p0-integration-20261130`, lalu CTO push ulang **sekali** | **Admin repo / Owner** | Perlu keputusan tertulis; PM tidak bisa mengubah aturan server |
| (b) Buat PR lewat UI | Jika push branch diblokir, unggah bundle patch / buat PR dari kanal UI yang diizinkan admin | **CTO + admin repo** | Tetap butuh izin admin; jangan force-push |
| (c) Kirim bundle patch | Kirim `/home/taradfs/cto/inbox/patches/stadione-p0/` + `SHA256SUMS.txt` ke remote lain/CTO; verifikasi `sha256sum -c` (5 OK) + `git apply --check`/`git apply` di worktree bersih `8ae519e` | **CTO** | Sudah terverifikasi 5/5 exit 0; menjaga nilai kerja tanpa network git |

**Dilarang:** push buta, force-push, push ke `main`, deploy, apply M-17, uang/kredensial baru.

## Blocker + pemilik

- Pre-receive hook / branch protection — **Pemilik: Owner / admin repo**.
- Pilihan opsi (a)/(b)/(c) — **Pemilik: CTO/Owner**.
- P0-05 tanda tangan — **Pemilik: Owner/CTO**.
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
