# P0-02 Implementation — Audit Permanen + Atomik (worktree terpisah)

Jam: 2026-11-30T06:13:07+07:00 (`date -Is`)  
Worktree: `/home/taradfs/.local/share/opencode/worktree/bcc306/p0-02-audit-atomic-20261130` (branch `feat/pm/J2/P0-02-audit-atomic`, basis `8ae519e` — sama dengan basis P0-01 sebelum commit).  
Status: **DONE(scope) / COMMITTED di worktree. BELUM CLOSED** — migrasi belum di-apply, belum staging, belum tanda tangan.  
Gate CTO: **JANGAN deploy** sampai P0-01, P0-02, P0-04, P0-05 tutup + verifikasi visual Owner. Rekomendasi P0-03/P0-06 menyusul belum disetujui untuk produksi.

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `git worktree add -b feat/pm/J2/P0-02-audit-atomic ... 8ae519e` | 0 | worktree baru, HEAD `8ae519e` |
| C2 | `node --experimental-strip-types --test tests/juara/audit-atomic.test.ts tests/juara/authz.test.ts tests/juara/rbac.test.ts tests/juara/capabilities.test.ts` | **0** | **tests 21 / pass 21 / fail 0** (300.1 ms) |
| C3 | `node --experimental-strip-types --test tests/juara/*.test.ts` | **0** | **tests 82 / pass 82 / fail 0** (627.8 ms) — tidak ada regresi |
| C4 | `npx tsc --noEmit --pretty false` | **0** | tanpa output |
| C5 | `date -Is` | 0 | `2026-11-30T06:13:07+07:00` |

Catatan: `node_modules` di worktree adalah symlink ke repo utama untuk menjalankan test; **tidak di-commit**.

## Path:baris implementasi

### Migration M-17 (RENCANA, TIDAK DI-APPLY)

`database/juara/migrations/20261130000017_juara_audit_atomic.sql`
- `:6` — `ALTER TABLE juara_audit_logs ADD COLUMN IF NOT EXISTS idem_key TEXT`
- `:8-10` — unique index parsial `(club_id, idem_key)` untuk idempotensi
- `:12` — `REVOKE UPDATE, DELETE ON juara_audit_logs FROM authenticated, service_role` (append-only)
- `:14` — fungsi `juara_write_audit(...)` `SECURITY DEFINER`; menolak actor/club di luar membership (`42501`) dan `ON CONFLICT DO NOTHING` pada `:26`
- `:45` — `juara_insert_playbook_audited(...)` — aksi + audit dalam satu RPC/transaksi
- `:73` — `juara_set_vision_draft_audited(...)` — aksi + audit dalam satu RPC/transaksi

### Helper TypeScript

`src/lib/juara/audit-write.ts`
- `:6` — `AUDITED_RPC` (nama RPC audited)
- `:55` — `idemKeyFor()` deterministik dari club/actor/action/target/revision
- `:68` — `auditIdFromIdemKey()` UUID deterministik (versi 5)
- `:79` — `buildAuditParams()` — menolak actor/club asing, aksi tak dikenal/sensitif, target table asing; `p_actor_user_id` selalu dari identity sesi
- `:109` — `isMissingAuditedRpc()` untuk deteksi fallback (PGRST202 / function not found)

### Test negatif

`tests/juara/audit-atomic.test.ts`
- `:21` actor asing → `AUDIT_ACTOR_MISMATCH`
- `:28` club asing → `AUDIT_CLUB_MISMATCH`
- `:35` aksi sensitif/tidak dikenal → `AUDIT_ACTION_INVALID`
- `:46` target table asing → `AUDIT_TARGET_INVALID`
- `:53` payload audit memakai actor/club dari sesi
- `:65` idem key & audit id deterministik
- `:73` deteksi RPC missing
- `:80` kontrak nama RPC M-17

## Yang SUDAH (DONE(scope))

- Kontrak audit atomik: aksi + audit dalam satu RPC lewat `juara_*_audited`.
- Append-only: UPDATE/DELETE dicabut; INSERT hanya lewat `SECURITY DEFINER`.
- Idempotensi: `idem_key` + `audit_id` deterministik; retry tidak menggandakan.
- Redaksi: `action` divalidasi terhadap allowlist; field sensitif dilarang di `action`.
- Negative tests: 8 test audit + regresi 13 test authz/rbac/capabilities = 21/21; full suite 82/82; tsc exit 0.

## Yang BELUM (kenapa belum CLOSED)

| Bukti kurang | Status | Pemilik |
|---|---|---|
| M-17 di-apply di staging (bukan produksi) | NOT APPLIED — dilarang tanpa lampu hijau | CTO/Owner |
| Route `playbooks/route.ts` & `vision/draft/route.ts` dipindah ke RPC audited | BELUM — sengaja tidak disatukan; CTO minta review urutan integrasi | CTO/PM |
| Readback `juara_audit_logs` di staging (1 aksi = 1 baris, actor/club benar) | NOT-TESTED | PM |
| Failure injection + retry staging (audit rollback/tanpa duplikat) | NOT-TESTED | PM |
| Cross-tenant/role denial di staging | NOT-TESTED | PM |
| Capture screenshot 1440/1024/768/390 + MANIFEST | NOT-CAPTURED | PM |
| Tanda tangan `VISUALLY ACCEPTED` | BELUM ADA | OwnerRep/Owner |

Tidak ada klaim CLOSED sebelum semua baris di atas terpenuhi.

## Blocker + pemilik

- Integrasi worktree P0-01 + P0-02 ke kode utama — Pemilik: CTO (review urutan integrasi).
- Apply M-17 di staging — Pemilik: CTO/Owner (lampu hijau eksplisit).
- Test staging + capture — Pemilik: PM / JUARA dev lane (model gratis).
- Tanda tangan visual — Pemilik: OwnerRep/Owner.
- Deploy produksi — Pemilik: CTO/Owner; dilarang sampai gate terbuka.
