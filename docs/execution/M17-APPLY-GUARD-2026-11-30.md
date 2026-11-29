# M-17 Apply Guard — 30 Nov 2026

Jam: 2026-11-30T06:49:04+07:00 (`date -Is`)  
Status: **BELUM DI-APPLY — TIDAK ADA MIGRASI, TIDAK ADA STAGING APPLY, TIDAK ADA PRODUKSI.**  
Objek: `database/juara/migrations/20261130000017_juara_audit_atomic.sql` (M-17, P0-02 audit atomik).  
Gate CTO: M-17 **dilarang di-apply ke staging maupun produksi tanpa lampu hijau tertulis**.  
Fakta: file M-17 ada di worktree integrasi `p0-integration-20261130` (HEAD `aa7c78f`), **tidak ada di repo utama** (`main` `07b9eed`).

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `date -Is` | 0 | `2026-11-30T06:49:04+07:00` |
| C2 | `git -C /home/taradfs/stadione-v2 rev-parse --short HEAD` | 0 | `07b9eed` |
| C3 | `ls /home/taradfs/stadione-v2/database/juara/migrations/20261130000017_juara_audit_atomic.sql` | **2** | file **tidak ada di main** |
| C4 | `ls /home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130/database/juara/migrations/20261130000017_juara_audit_atomic.sql` | **0** | file ada di worktree integrasi |
| C5 | `sha256sum <file M-17 di worktree>` | 0 | `da8dcdfe199e56b38c407edb860a9123acdb9c0bfcecee98bd5a5cf2d8f0f998` |
| C6 | `grep -n "ALTER TABLE\|CREATE UNIQUE INDEX\|REVOKE UPDATE\|CREATE OR REPLACE FUNCTION\|ON CONFLICT" <file>` | 0 | baris 6,8,12,14,35,45,73 (rincian di bawah) |
| C7 | `grep -n "backup\|rollback\|lampu hijau" docs/juara/INTEGRATION_RECONCILIATION_PLAN.md` | 0 | `:71`, `:86` restore dari backup; `:109` lampu hijau Owner untuk staging |

Test dijalankan: **0**, pass/fail **0/0** (dokumen guard, bukan apply).

## Isi M-17 (path:baris, terverifikasi)

Worktree: `/home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130/database/juara/migrations/20261130000017_juara_audit_atomic.sql`
- `:6` — `ALTER TABLE juara_audit_logs ADD COLUMN IF NOT EXISTS idem_key TEXT` (additive)
- `:8-10` — unique index parsial `(club_id, idem_key)` (idempotensi)
- `:12` — `REVOKE UPDATE, DELETE ON juara_audit_logs FROM authenticated, service_role` (append-only)
- `:14` — `CREATE OR REPLACE FUNCTION juara_write_audit(...)` SECURITY DEFINER
- `:35` — `ON CONFLICT ... DO NOTHING`
- `:45` — `juara_insert_playbook_audited(...)` (aksi+audit satu transaksi)
- `:73` — `juara_set_vision_draft_audited(...)` (aksi+audit satu transaksi)
- sha256: `da8dcdfe199e56b38c407edb860a9123acdb9c0bfcecee98bd5a5cf2d8f0f998`

## Prasyarat tertulis (WAJIB sebelum apply)

1. **Lampu hijau tertulis dari CTO/Owner** di sesi PM ini, menyebut eksplisit: "izin apply M-17 ke staging" (atau produksi, terpisah). Pertanyaan "bagaimana cara kerjanya" **bukan** izin.
2. Worktree integrasi sudah di-merge/push ke main **hanya jika CTO memerintahkan**; saat ini M-17 belum di main (C3 exit 2).
3. P0-01/P0-02/P0-04 sudah menyatu (worktree integrasi `aa7c78f`), test gabungan 91/91 pass, tsc exit 0; P0-05 tetap `BUTUH OWNER`.
4. Target lingkungan dinyatakan: **staging lokal/terisolasi dulu**; produksi butuh lampu hijau terpisah + 6 blocker `DEPLOY_READINESS.md` + verifikasi visual Owner.
5. Backup database target diverifikasi (lihat §Backup).
6. Rollback rehearsal siap dan dieksekusi di staging sebelum produksi (lihat §Rollback).
7. Catat `date -Is`, HEAD/commit, sha256 migration, perintah + exit code, angka test ke dalam bukti permanen.

## Backup (sebelum apply)

- Ambil dump logis read-only dari database target sebelum migrasi (mis. `pg_dump --schema-only` + `pg_dump --data-only` untuk tabel yang terdampak: `juara_audit_logs`, `juara_club_members`, `juara_playbooks`, `juara_clubs`).
- Simpan di path persisten `docs/juara/backups/<tanggal>-M17/` (bukan `/tmp`), dengan `sha256sum` dan `date -Is`.
- Verifikasi dump bisa dibaca ulang (`wc -c`, `head`) sebelum apply; jangan hapus backup sampai rollback rehearsal lulus.
- Catat daftar objek yang akan berubah: kolom `idem_key`, index `juara_audit_logs_idem_key_uidx`, grant/revoke, 3 fungsi (`juara_write_audit`, `juara_insert_playbook_audited`, `juara_set_vision_draft_audited`).

## Verifikasi sesudah apply (staging)

| Pemeriksaan | Perintah/contoh | Kriteria |
|---|---|---|
| Kolom & index ada | `psql` read-only: `\d juara_audit_logs` | `idem_key` ada; index unik parsial ada |
| Append-only | coba `UPDATE juara_audit_logs` sebagai `authenticated` | ditolak (privilege error) |
| Writer berizin | `SELECT has_function_privilege('authenticated','juara_write_audit(uuid,uuid,uuid,varchar,varchar,uuid,text)','EXECUTE')` | `true`; `anon`/`public` `false` |
| Atomik/readback | jalankan 1 aksi via RPC audited; query `juara_audit_logs` | tepat 1 baris, actor/club dari sesi, action sesuai |
| Idempotensi | ulangi RPC yang sama | tetap 1 baris (`ON CONFLICT DO NOTHING`) |
| Failure injection | inject error sebelum commit | audit ikut rollback, tidak orphan |
| Cross-tenant | actor klub A akses klub B | ditolak `42501`/policy |
| Regresi | `tests/juara/*.test.ts`, `npx tsc --noEmit` | 91/91 pass, exit 0 |

Setiap hasil + exit code + jam dicatat; **tidak ada klaim CLOSED** hanya dari verifikasi lokal.

## Rollback

1. Simpan daftar objek M-17 (di atas) + backup sebelum apply.
2. Rollback SQL (hanya bila lampu hijau rollback diberikan): `DROP FUNCTION IF EXISTS juara_insert_playbook_audited(...); DROP FUNCTION IF EXISTS juara_set_vision_draft_audited(...); DROP FUNCTION IF EXISTS juara_write_audit(...); DROP INDEX IF EXISTS juara_audit_logs_idem_key_uidx; ALTER TABLE juara_audit_logs DROP COLUMN IF EXISTS idem_key; REVOKE/GRANT policy kembali seperti sebelum apply.` — urutan: fungsi → index → kolom → hak akses.
3. Setelah rollback, verifikasi `\d juara_audit_logs` kembali ke shape sebelum M-17 dan test regresi lulus.
4. Jika rollback gagal: **berhenti**, jangan lanjut produksi, laporkan CTO/Owner dengan dump error + jam.

## Siapa boleh memberi lampu hijau

| Tindakan | Pemilik lampu hijau | Catatan |
|---|---|---|
| Apply M-17 ke staging | **CTO/Owner** (tertulis di sesi PM) | PM tidak boleh apply atas inisiatif sendiri |
| Apply M-17 ke produksi | **Owner** (tertulis, terpisah) | CTO tidak boleh menandatangani atas nama Owner; butuh gate 6 blocker + visual |
| Merge/push worktree integrasi ke main | **CTO** | belum dilakukan |
| Deploy UI v0.2.1 | **Owner** | setelah P0-01/02/04/05 tutup + visual acceptance |

## Blocker + pemilik

- M-17 belum di-apply — **Pemilik: CTO/Owner** (belum ada lampu hijau tertulis).
- P0-05 tanda tangan — **Pemilik: Owner/CTO** (`BUTUH OWNER`).
- Backup/verifikasi/rollback staging — **Pemilik: PM** (setelah izin).
- Gate deploy — **Pemilik: CTO/Owner**; status **TIDAK DEPLOY**.
