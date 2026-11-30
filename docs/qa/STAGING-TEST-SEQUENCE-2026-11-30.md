# Staging Test Sequence — JUARA P0 (desain urutan, BELUM dieksekusi)

Jam: 2026-11-30T08:02:33+07:00 (`date -Is`)  
Status: **RENCANA EKSEKUSI — tidak ada staging test yang dijalankan pada checkpoint ini.**  
Gate: M-17 **belum di-apply**; staging write/apply hanya dengan lampu hijau tertulis CTO/Owner (`docs/execution/M17-APPLY-GUARD-2026-11-30.md:6,40`).  
Ruang lingkup: 91 test + `tsc` + readback audit + failure injection + idempotensi + cross-tenant denial, lalu capture visual.

## Observed commands + exit code (bukti lokal, bukan staging)

| Command | Exit | Hasil | Sumber |
|---|---|---|---|
| `date -Is` | 0 | `2026-11-30T08:02:33+07:00` | checkpoint ini |
| `git rev-parse --short HEAD` (main) | 0 | `101cf65` | checkpoint ini |
| `grep -n "91/91\|tsc..." docs/execution/P0-INTEGRATION-HANDOFF-2026-11-30.md` | 0 | `:41-44` | 18/18, 9/9, 91/91, tsc 0 |
| `grep -n "18/18\|9/9\|91/91\|tsc" <integration>/P0-INTEGRATION-EVIDENCE-...md` | 0 | `:45-52` | bukti test integrasi `aa7c78f` |
| `grep -n "Verifikasi sesudah apply\|Failure injection" docs/execution/M17-APPLY-GUARD-2026-11-30.md` | 0 | `:52,61` | daftar verifikasi staging |

Test staging checkpoint ini: **0**, pass/fail **0/0**. Semua angka di bawah adalah **target**, bukan hasil staging.

## Prasyarat (STOP bila belum)

1. Lampu hijau tertulis CTO/Owner untuk apply M-17 ke staging lokal/terisolasi (bukan produksi).
2. Worktree integrasi `aa7c78f` sudah masuk main/remote sesuai keputusan CTO (push saat ini ditolak hook — `STADIONE-PUSH-REJECTION-EVIDENCE:24-30`).
3. Backup database staging terverifikasi (`M17-APPLY-GUARD:44-49`), rollback siap (`:68-72`).
4. Akun QA aman berlabel `DATA CONTOH`; tidak ada kredensial baru/token di artefak.

## Urutan eksekusi

### S1 — Test & typecheck (lokal/main, sebelum staging write)

```bash
cd /home/taradfs/stadione-v2
export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH
node --experimental-strip-types --test tests/juara/*.test.ts   # target: exit 0, 91/91 pass, 0 fail
npx tsc --noEmit --pretty false                               # target: exit 0
date -Is
```
Bukti lama (integration `aa7c78f`): 91/91 exit 0, tsc exit 0 — `P0-INTEGRATION-HANDOFF:41-44`. **STOP** bila exit ≠ 0 atau fail > 0.

### S2 — Apply M-17 ke staging (HANYA dengan lampu hijau)

```bash
# target: asumsikan koneksi staging read/write sudah diberikan; jangan jalankan di checkpoint ini
psql "$STAGING_URL" -f /home/taradfs/.local/share/opencode/worktree/bcc306/p0-integration-20261130/database/juara/migrations/20261130000017_juara_audit_atomic.sql
echo "APPLY_EXIT=$?"
```
File: `:6` kolom `idem_key`, `:8` unique index, `:12` revoke UPDATE/DELETE, `:14` `juara_write_audit`, `:35` `ON CONFLICT DO NOTHING`, `:45` & `:73` wrapper audited. **STOP** bila `APPLY_EXIT≠0`; jangan lanjut.

### S3 — Readback audit (staging, read-only)

```bash
psql "$STAGING_URL" -c "\d juara_audit_logs"   # target: idem_key + index ada
psql "$STAGING_URL" -t -A -c "SELECT count(*) FROM juara_audit_logs WHERE action='playbook.insert' AND club_id='$QA_CLUB';"
psql "$STAGING_URL" -t -A -c "SELECT actor_user_id, club_id, action, target_table, target_id, created_at FROM juara_audit_logs WHERE action='playbook.insert' AND club_id='$QA_CLUB' ORDER BY created_at DESC LIMIT 1;"
echo "READBACK_EXIT=$?"
```
Target: tepat 1 baris untuk aksi uji, actor/club dari sesi QA, `created_at` tercatat. **STOP** bila 0 baris, >1 baris, atau actor/club salah.

### S4 — Idempotensi retry (staging write)

```bash
# ulangi RPC audited yang sama dengan p_audit_id / p_idem_key yang sama
psql "$STAGING_URL" -c "SELECT juara_insert_playbook_audited(..., '$AUDIT_ID', '$ACTOR', 'playbook.insert', 'juara_playbooks', '$TARGET_ID', '$IDEM_KEY');"
psql "$STAGING_URL" -c "SELECT juara_insert_playbook_audited(..., '$AUDIT_ID', '$ACTOR', 'playbook.insert', 'juara_playbooks', '$TARGET_ID', '$IDEM_KEY');"
psql "$STAGING_URL" -t -A -c "SELECT count(*) FROM juara_audit_logs WHERE idem_key='$IDEM_KEY';"   # target: 1
```
**STOP** bila count ≠ 1 (`ON CONFLICT DO NOTHING` gagal).

### S5 — Failure injection (staging write, transaksi dibatalkan)

```bash
psql "$STAGING_URL" <<'SQL'
BEGIN;
SELECT juara_insert_playbook_audited(...);   -- aksi + audit dalam transaksi
RAISE EXCEPTION 'INJECTED_FAILURE';          -- error sebelum COMMIT
ROLLBACK;
SQL
psql "$STAGING_URL" -t -A -c "SELECT count(*) FROM juara_audit_logs WHERE idem_key='$INJECT_IDEM';"  # target: 0
```
Target: audit ikut rollback, tidak orphan. **STOP** bila count > 0.

### S6 — Append-only & cross-tenant denial

```bash
psql "$STAGING_URL" -c "UPDATE juara_audit_logs SET action='x' WHERE idem_key='$IDEM_KEY';"  # target: ditolak (42501)
# actor klub A mencoba p_club_id klub B lewat RPC audited -> target: ditolak 42501 / policy
```
**STOP** bila UPDATE berhasil atau cross-tenant diterima.

### S7 — Capture visual (setelah S1–S6 lolos)

```bash
node scripts/qa/capture-juara-8.mjs --dry-run   # sudah 32 file, exit 0 (commit 18452cc)
node scripts/qa/capture-juara-8.mjs              # HANYA dengan izin; hasil: MANIFEST + SHA256SUMS
```
OwnerRep/Owner menandatangani `VISUALLY ACCEPTED` (`VISUAL_ACCEPTANCE_STANDARD.md:11-15`).

## Kriteria STOP umum

1. Lampu hijau M-17/staging tidak ada → **STOP** sebelum S2.
2. S1 exit ≠ 0 / fail > 0 → **STOP**, jangan lanjut staging.
3. S2 apply exit ≠ 0 → **STOP**, jalankan rollback `M17-APPLY-GUARD:68-72`.
4. S3–S6 angka tidak sesuai target → **STOP**, jangan klaim P0-02 CLOSED.
5. Ada kredensial/token pribadi di log/artefak → **STOP**, redaksi `[REDACTED]` sesuai standar transkrip.
6. Kode berubah setelah `aa7c78f` → **STOP**, ulang S1 + recapture.
7. Deploy produksi tanpa tanda tangan Owner & visual → **STOP**.

## Bukti yang harus dikumpulkan per langkah

- `date -Is`, command persis, exit code, angka pass/fail/count, SHA commit build, `path:baris` artefak.
- S3–S6: query readback + hasil `count(*)`, log failure injection, log denial.
- S7: `MANIFEST.md`, `SHA256SUMS.txt`, `capture.log`, 32 PNG, tanda tangan reviewer.

## Blocker + pemilik

- Apply/staging & failure injection — **Pemilik: CTO/Owner** (lampu hijau) + **PM** (eksekusi).
- Test S1 — **Pemilik: PM** (worktree/main, gratis).
- Capture & tanda tangan visual — **Pemilik: PM** + **OwnerRep/Owner**.
- Gate deploy — **Pemilik: CTO/Owner**; status **TIDAK DEPLOY**.
