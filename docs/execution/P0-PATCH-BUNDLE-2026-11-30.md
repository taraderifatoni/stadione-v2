# P0 Patch Bundle — untuk CTO (SSH GitHub menggantung)

Jam: 2026-11-30T06:52:14+07:00 (`date -Is`)  
Status: **BUNDLE LOKAL SIAP. TIDAK ADA push/network/merge/deploy/apply M-17/uang/kredensial.**  
Sumber: worktree integrasi `p0-integration-20261130`, HEAD `aa7c78f` (basis `8ae519e`).  
Blocker CTO: remote `git@github.com:taraderifatoni/stadione-v2.git`, unit `stad-push` timeout (2m), `journalctl` `Failed with result 'timeout'`, `git ls-remote --heads origin` tidak mengembalikan branch. Ini blocker teknis, bukan kegagalan kerja.

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `date -Is` | 0 | `2026-11-30T06:52:14+07:00` |
| C2 | `git -C <integration> log --oneline 8ae519e..aa7c78f` | 0 | **5 commit** (lihat catatan) |
| C3 | `mkdir -p /home/taradfs/cto/inbox/patches/stadione-p0; git format-patch 8ae519e..aa7c78f -o <dir>` | **0** | **5 file `.patch`** |
| C4 | `sha256sum *.patch > SHA256SUMS.txt` | 0 | 5 hash |
| C5 | `git worktree add .../p0-patch-verify 8ae519e` | 0 | salinan bersih, HEAD `8ae519e` |
| C6 | `git am --check <patch>` (perintah CTO) | **129** | `error: unknown option 'check'` — git 2.53.0 tidak mendukung opsi ini |
| C7 | `git apply --check <patch>` + `git apply <patch>` berurutan | **0 / 0 semua** | 5/5 check lolos, 5/5 apply lolos, tanpa commit |
| C8 | `git -C <verify> rev-parse --short HEAD` | 0 | tetap `8ae519e` (tidak ada commit) |

Catatan penting: CTO menyebut "4 file .patch", tetapi rentang `8ae519e..aa7c78f` berisi **5 commit** (termasuk `1cae66a`, dokumen konflik pertama). Bundle dibuat persis sesuai rentang yang diperintahkan; tidak ada patch yang dibuang/ditambah. `git am --check` tidak tersedia di git 2.53.0 → digunakan `git apply --check` sebagai pengganti verifikasi, dicatat terbuka (bukan disembunyikan).

## Daftar patch + sha256

| # | File | sha256 | Commit asal |
|---|---|---|---|
| 1 | `0001-fix-juara-reject-foreign-club-hints-from-request-P0-.patch` | `2867fa08710b6da59347d4903e4a008d859fc4a92f434445c54e6db0fa0d9698` | `f0d4e83` (P0-01) |
| 2 | `0002-fix-juara-atomic-audit-writer-contract-and-negative-.patch` | `a4152a29491e6ead8313406dc5bc75a258d6d157605357ced7d835a581385d39` | `daba0ba` (P0-02) |
| 3 | `0003-docs-pm-integration-stopped-at-P0-01-P0-04-import-co.patch` | `578ff310a04b560f08d147d8e91897edae2c3531c26d1cfd0a5f7e2079334e7d` | `1cae66a` (dokumen konflik) |
| 4 | `0004-fix-juara-redact-API-responses-by-role-P0-04-signoff.patch` | `c0cae1e47a504c4e5b53685ec277524b95c8faf910711ba374796a7c44ef0f64` | `8eb1cf1` (P0-04 + signoff pack) |
| 5 | `0005-docs-pm-record-explicit-import-resolution-and-integr.patch` | `5cc3a08030eb96e5b6f54a029f4f13ab0d47c4132215985b42acc3cda7e2adca` | `aa7c78f` (bukti integrasi) |

`SHA256SUMS.txt`: `/home/taradfs/cto/inbox/patches/stadione-p0/SHA256SUMS.txt` (exit C4 = 0).

## Hasil verifikasi `git apply --check` (urutan)

| Patch | CHECK exit | APPLY exit |
|---|---:|---:|
| 0001 | 0 | 0 |
| 0002 | 0 | 0 |
| 0003 | 0 | 0 |
| 0004 | 0 | 0 |
| 0005 | 0 | 0 |

Salinan verifikasi: `/home/taradfs/.local/share/opencode/worktree/bcc306/p0-patch-verify` — HEAD tetap `8ae519e`, worktree menjadi dirty karena patch diterapkan untuk membuktikan urutan; **tidak ada commit** di salinan ini. Beberapa patch menghasilkan peringatan `trailing whitespace` pada baris dokumen, tidak menggagalkan `git apply` (exit 0).

## Instruksi push oleh CTO saat jaringan pulih

1. Verifikasi integritas bundle:
   `cd /home/taradfs/cto/inbox/patches/stadione-p0 && sha256sum -c SHA256SUMS.txt` → harus `OK` untuk 5 file.
2. Di worktree integrasi `p0-integration-20261130` (HEAD `aa7c78f`), lakukan push/merge ke main **hanya setelah SSH GitHub pulih** dan CTO memberi lampu hijau:
   `git -C /home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130 push origin feat/pm/J2/p0-integration-20261130` (atau alur merge yang CTO pilih).
3. Ulangi verifikasi di main setelah integrasi: `npx tsc --noEmit` + `node --experimental-strip-types --test tests/juara/*.test.ts` → ekspektasi exit 0, 91/91 pass.
4. **Jangan** apply M-17 tanpa lampu hijau tertulis (`docs/execution/M17-APPLY-GUARD-2026-11-30.md`).
5. **Jangan** deploy; gate menunggu P0-05 tanda tangan + capture visual Owner.

## Blocker + pemilik

- SSH GitHub timeout — **Pemilik: CTO** (infrastruktur/jaringan).
- Push/merge ke main — **Pemilik: CTO**.
- P0-05 tanda tangan — **Pemilik: Owner/CTO** (`BUTUH OWNER`).
- Capture + visual — **Pemilik: PM** (wrapper) + **OwnerRep/Owner** (review).
- Gate deploy — **Pemilik: CTO/Owner**; **TIDAK DEPLOY**.
