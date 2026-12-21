# P0 Status Reconcile — P0_DEPLOY_BLOCKERS vs implementasi aktual

Jam: 2026-11-29T19:41:36+07:00 (`date -Is`)  
HEAD: `213b309` (docs-only sejak `c65272a`; UI tidak berubah).  
Sumber gate: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md` (6 P0 Open).  
Sifat: **baca-saja, rekonsiliasi status. Tidak ada deploy/migrasi/restart/kode produksi.**

## Perintah + exit code (observed)

| # | Command | Exit | Output |
|---|---|---|---|
| C1 | `grep -n "requireCapability\|clubId\|does not trust" src/lib/juara/server/authz.ts` | **0** | `:8,31,57` — helper server-side `requireCapability`, clubId dari membership |
| C2 | `grep -rn "INSERT INTO juara_audit_logs" database/juara/migrations/ src/lib/juara src/app/api/juara` | **1** | 0 baris — tidak ada writer audit |
| C3 | `grep -rn "deleg\|delegation" database/juara/migrations/ src/lib/juara/` | **1** | 0 baris — tidak ada model delegasi |
| C4 | `grep -rn "redactForRole" src/` | **0** | hanya `src/lib/juara/capabilities.ts:51` — fungsi ada, **tidak dipanggil** di route |
| C5 | `grep -n "MATRIX\|export function can" src/lib/juara/capabilities.ts` | **0** | `:25,40,41` — matrix role statis |
| C6 | `grep -rn "snapshot\|approval" src/lib/juara src/app/api/juara database/juara/migrations` | **1** | 0 baris — tidak ada snapshot approval |
| C7 | `grep -n "juara_current_club_id\|juara_can_edit" database/juara/migrations/20261124000014_juara_action_policies.sql` | **0** | `:8-35` policies SELECT + helper |

Test dijalankan: **0**, pass/fail **0/0** (rekonsiliasi, bukan eksekusi test).

## Rekonsiliasi per P0

| ID | Status gate lama | Bukti kode aktual (path:baris) | Status hari ini | Alasan |
|---|---|---|---|---|
| P0-01 | Open | `src/lib/juara/server/authz.ts:31-58` (`requireCapability`: session → membership → capability; clubId dari `data.club_id`, bukan request), `:27-30` komentar "Does not trust a club_id from the request"; `src/lib/juara/server-auth.ts:24-46`; `src/app/api/juara/v1/clubs/me/route.ts:13-18` (query club by membership clubId); `database/juara/migrations/20261124000014_juara_action_policies.sql:8-35` (RLS SELECT-only + `juara_current_club_id()`). | **PARTIAL / NOT-TESTED** | Sebagian RBAC server-side sudah ada, tapi defect review "simulasi frontend" berasal dari prototipe v0.2.1; **belum ada test negatif cross-tenant/role + bukti staging** untukv0.2.1. Tidak bisa Closed hari ini. |
| P0-02 | Open | Tabel `database/juara/migrations/20261123000004_juara_projections_audit.sql:27,39,46`; C2 exit 1 = tidak ada writer. | **Open / NOT-TESTED** | Tabel ada, tidak ada `INSERT INTO juara_audit_logs`; tidak ada atomisitas/append-only. |
| P0-03 | Open | C3 exit 1; `database/juara/migrations/20261123000001_juara_tenant_identity.sql:16-20` tanpa field delegasi; `src/lib/juara/capabilities.ts:25-42` statis. | **Open / NOT-TESTED** | Delegasi masih fixture/manual; tidak ada model/data/helper. |
| P0-04 | Open | C4 exit 0 tapi hanya definisi `src/lib/juara/capabilities.ts:51-60` (`redactForRole`); tidak ada pemanggil di `src/app/api/juara/**`. | **PARTIAL / NOT-TESTED** | Helper redaction ada tetapi tidak terpakai; tidak ada test redaction/export/log/review keamanan. |
| P0-05 | Open | C5 exit 0; `src/lib/juara/capabilities.ts:25-42`; `src/lib/juara/server/authz.ts:53-54` gate `can()`. | **PARTIAL / BUTUH OWNER** | Gate teknis sebagian ada, tetapi **tidak ada sign-off Owner/CTO** untuk capability v0.2.1 dan demo/prod split. |
| P0-06 | Open | C6 exit 1 = tidak ada `snapshot`/`approval` di source/migration. | **Open / NOT-TESTED** | Tidak ada snapshot before/after; prasyarat writer audit P0-02 belum ada. |

## Yang benar-benar bisa ditutup hari ini

**Tidak ada (0 dari 6) yang memenuhi kriteria Closed hari ini.**  
Alasan: semua butuh bukti test + staging dan/atau tanda tangan; tidak ada satu pun yang memiliki paket bukti lengkap. Dua item mendekati: P0-01 dan P0-04 (**PARTIAL**, bukan Closed), P0-05 **BUTUH OWNER**. Tidak boleh menaikkan status menjadi Closed hanya karena kode parsial ada — aturan `VISUAL_ACCEPTANCE_STANDARD.md:11-14` dan SOP `DONE` vs `NOT-TESTED`.

## Urutan & pemilik penutupan

P0-05 (sign-off Owner/CTO) → P0-02 (writer audit atomik) → P0-01 (test negatif tenant/role) → P0-06 (snapshot approval) → P0-04 (pakai `redactForRole` + test) → P0-03 (model delegasi). Setiap penutupan wajib: command + exit code + pass/fail + SHA + path:baris + jam + screenshot app berjalan + tanda tangan OwnerRep/Owner.

## Blocker + pemilik

- 6 P0 belum Closed — Pemilik: PM / JUARA dev lanes (model gratis).
- P0-05 sign-off capability — Pemilik: Owner/CTO.
- Test negatif + staging evidence — Pemilik: PM; review visual — Pemilik: OwnerRep/Owner.
- Gate deploy tetap **TIDAK DEPLOY** — Pemilik: CTO/Owner.
