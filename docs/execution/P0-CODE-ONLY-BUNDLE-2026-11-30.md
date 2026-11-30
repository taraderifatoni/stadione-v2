# P0 Code-Only Bundle — 30 Nov 2026 (work order #28)

Jam: 2026-11-30T08:11:01+07:00 (`date -Is`)  
Status: **BUNDLE KODE SAJA SIAP. TIDAK ADA push/network/deploy/apply M-17.**  
Alasan: hook repo menolak bundle 5 patch (`STADIONE-PUSH-REJECTION:24-30`). Bundle ini membuang 2 commit dokumen konflik/bukti (`1cae66a`, `aa7c78f`) dan hanya mengambil path `src/`, `database/`, `tests/` dari rentang `8ae519e..8eb1cf1`.

## Observed commands + exit code

| Command | Exit | Hasil |
|---|---|---|
| `date -Is` | 0 | `2026-11-30T08:11:01+07:00` |
| `git -C <integration> format-patch 8ae519e..8eb1cf1 -- src database tests -o <dir>` | **0** | **3 patch** (hanya kode/test/migrasi) |
| `grep -h '^diff --git' *.patch` | 0 | 14 path, semuanya `src/`, `database/`, `tests/` — **0 path `docs/`** |
| `sha256sum *.patch > SHA256SUMS.txt` | **0** | 3 hash |
| `git worktree add <verify> 8ae519e` | 0 | HEAD `8ae519e`, status bersih |
| `git apply --check <patch>` + `git apply <patch>` berurutan | **0/0 semua** | 3/3 CHECK lolos, 3/3 APPLY lolos, HEAD tetap `8ae519e`, tidak ada commit |

## Daftar 3 patch (kode saja)

| # | File | sha256 | Commit asal |
|---|---|---|---|
| 1 | `0001-fix-juara-reject-foreign-club-hints-from-request-P0-.patch` | `6deb2f8f4c7ab6dba844f85ac2ac2f7a46fc27525dbdab40741e1cdd00a7ff9b` | `f0d4e83` (P0-01) |
| 2 | `0002-fix-juara-atomic-audit-writer-contract-and-negative-.patch` | `04c8c9548be671089ca480af4104f914e0ba1e1ae0aea1173a6056e30db30b25` | `daba0ba` (P0-02) |
| 3 | `0003-fix-juara-redact-API-responses-by-role-P0-04-signoff.patch` | `ae8611c054d182d69ea54cce37ff4e7e5e3ad86f8a8b05c95c47b8ac415b4154` | `8eb1cf1` (P0-04, hanya path kode) |

Lokasi: `/home/taradfs/cto/inbox/patches/stadione-p0-code-only/` (3 patch + `SHA256SUMS.txt`).  
Commit dokumen yang **dibuang dari bundle**: `1cae66a` (dokumen konflik), `aa7c78f` (bukti integrasi). Keduanya tetap ada di worktree integrasi `cd64ce3` untuk jejak audit.

## Verifikasi penerima (terbukti)

Worktree verifikasi bersih: `/home/taradfs/.local/share/opencode/worktree/bcc306/p0-code-only-verify`, HEAD `8ae519e`.

| Patch | CHECK_EXIT | APPLY_EXIT |
|---|---:|---:|
| 0001 | 0 | 0 |
| 0002 | 0 | 0 |
| 0003 | 0 | 0 |

Setelah apply, worktree verifikasi dirty (perubahan kode), HEAD tetap `8ae519e` — **tidak ada commit**. Repo utama 265 dirty tidak disentuh; worktree/engine PM lain tidak disentuh.

## Instruksi singkat untuk CTO

```bash
cd /home/taradfs/cto/inbox/patches/stadione-p0-code-only
sha256sum -c SHA256SUMS.txt   # ekspektasi: 3 OK, exit 0
# kirim 3 patch + SHA256SUMS.txt via kanal alternatif bila hook masih menolak
```

## Blocker + pemilik

- Hook repo / push — **Pemilik: Owner/admin repo + CTO**.
- Bundle code-only — **Pemilik: CTO** (pengiriman/verifikasi penerima).
- Apply M-17 — **Pemilik: CTO/Owner** (dilarang tanpa lampu hijau).
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
