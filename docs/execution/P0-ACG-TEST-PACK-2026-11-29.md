# P0 ACG Test Pack — 6 P0 untuk Deploy Gate UI v0.2.1

Jam penyusunan: 2026-11-29T19:35:19+07:00 (`date -Is`)  
Status: **PAKET RENCANA BUKTI — bukan results deploy; 6 P0 masih Open / NOT-TESTED.**  
Sumber gate: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md`, `docs/execution/P0-CLOSURE-EVIDENCE-2026-11-29.md`, `docs/execution/VISUAL_VERIFICATION_CHECKLIST-2026-11-29.md`.  
Keputusan CTO tetap: **JANGAN deploy/migrasi/restart sampai 6 P0 tutup + verifikasi visual Owner selesai.**  
HEAD saat disusun: `a176b0b` (sebelum commit paket ini).  

## Observed commands checkpoint ini (bukti baca-saja)

| # | Command | Exit | Output kunci |
|---|---|---|---|
| C1 | `cd /home/taradfs/stadione-v2 && grep -rn "INSERT INTO juara_audit_logs" database/juara/migrations/ src/lib/juara src/app/api/juara` | **1** | tidak ada writer audit → P0-02 akar gap |
| C2 | `cd /home/taradfs/stadione-v2 && grep -rn "deleg" database/juara/migrations/ src/lib/juara/` | **1** | tidak ada model/kode delegasi → P0-03 akar gap |
| C3 | `grep -n "juara_current_club_id\|juara_can_edit" database/juara/migrations/20261124000014_juara_action_policies.sql` | 0 | baris 8,12,16,20,24,28,32,35 (tenant policy + helper) |
| C4 | `grep -n "MATRIX\|export function can" src/lib/juara/capabilities.ts` | 0 | baris 25 (`MATRIX`), 40 (`can()`) — statis per role |
| C5 | worktree `w08-pm-semantics`: `node --experimental-strip-types --test tests/juara/projection/asof-negative.test.ts` | **0** | tests 1, pass 1, fail 0 (negative test as-of month-end, SHA `d2519b8`) |

Catatan: C5 adalah test W08, bukan penutup P0; dicatat sebagai bukti tooling test yang berfungsi. Tidak ada test P0 yang dijalankan checkpoint ini → **P0 test pass/fail = 0/0**.

## Paket bukti per P0

Semua `screenshot path` di bawah adalah **TARGET capture** (`docs/juara/screenshots/<checkpoint>/…`), belum ada file → status **NOT-CAPTURED**. Screenshot prototipe `docs/juara/design/chatgpt/deliverables/v0.2.1/screenshots/*.png` **DILARANG** dipakai sebagai bukti (`docs/VISUAL_ACCEPTANCE_STANDARD.md:30-31`).

### P0-01 — RBAC / isolasi data klub simulasi frontend

- Command bukti: `grep -n "juara_current_club_id\|juara_can_edit" database/juara/migrations/20261124000014_juara_action_policies.sql` → exit 0, baris 8-35 (policy SELECT + helper).
- Test yang harus dijalankan: negatif cross-tenant & role (OWNER/SD/lain) via server/RLS; angka wajib: pass ≥ 1, fail 0.
- Screenshot target: `docs/juara/screenshots/P0-01/owner-allowed-1440.png`, `.../foreign-denied-1440.png`, `.../denied-mobile-390.png`.
- Kriteria lulus: server-side RBAC + tenant isolation di semua endpoint/UI v0.2.1; akses asing ditolak; audit denial tercatat; OwnerRep PASS per screenshot.
- Tanda tangan: PM capture + MANIFEST → **OwnerRep** review → **Owner/OwnerRep** `VISUALLY ACCEPTED` → **CTO** gate.

### P0-02 — Audit belum permanen dan atomik

- Command bukti: C1 → exit **1** (tidak ada `INSERT INTO juara_audit_logs`). Rujuk `database/juara/migrations/20261123000004_juara_projections_audit.sql:27,39` (tabel + RLS) dan `:46` (policy lama).
- Test wajib: atomicity retry/failure injection; append-only denial; expected pass 4/4 minimal, fail 0.
- Screenshot target: `docs/juara/screenshots/P0-02/audit-view-1440.png`, `.../audit-filter-L1-L4-1024.png`, `.../audit-denied-update-390.png`.
- Kriteria lulus: tepat 1 baris audit per aksi kritikal, atomik; retry tidak duplikat; UPDATE/DELETE ditolak; readback staging benar.
- Tanda tangan: PM → OwnerRep → Owner → CTO.

### P0-03 — Delegasi fixture SEC / status manual

- Command bukti: C2 → exit **1**; `src/lib/juara/capabilities.ts:25-42` statis; `database/juara/migrations/20261123000001_juara_tenant_identity.sql:16-20` tanpa field delegasi.
- Test wajib: D-01..D-09 (lifecycle aktif/revoked/expired, scope mismatch, cross-tenant, hak terlarang); minimal 9/9 pass, fail 0.
- Screenshot target: `docs/juara/screenshots/P0-03/deleg-active-1440.png`, `.../deleg-revoked-1440.png`, `.../deleg-expired-390.png`.
- Kriteria lulus: tidak ada `deleg` fixture di produksi; revocation/expired langsung berlaku di list/detail/export/metadata; hak terlarang tidak diperoleh.
- Tanda tangan: PM → OwnerRep → Owner → CTO.

### P0-04 — Redaksi konten & metadata kerahasiaan

- Command bukti: `grep -n "redact\|metadata" src/lib/juara/capabilities.ts docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md` → exit **0**; `src/lib/juara/capabilities.ts:49,51` (helper `redactForRole`), `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:15` (P0-04).
- Test wajib: redaction field sensitif di export/log/UI; minimal 3/3 pass, fail 0.
- Screenshot target: `docs/juara/screenshots/P0-04/export-redacted-1440.png`, `.../metadata-redacted-1024.png`, `.../redacted-390.png`.
- Kriteria lulus: tidak ada field sensitif bocor; masking dicatat; review keamanan tertulis.
- Tanda tangan: PM → OwnerRep/Owner (review keamanan) → CTO gate.

### P0-05 — Capability tambahan belum disahkan

- Command bukti: C4 → exit 0, baris 25/40. Rencana: `docs/juara/P0-05_CLOSURE_PLAN.md`.
- Test wajib: negatif capability non-disahkan ditolak server; positif capability disahkan bekerja; minimal 2/2 pass, fail 0.
- Screenshot target: `docs/juara/screenshots/P0-05/demo-only-1440.png`, `.../blocked-capability-768.png`, `.../approved-capability-1440.png`.
- Kriteria lulus: matriks capability dengan status `APPROVED_PROD|DEMO_ONLY|BLOCKED` ditandatangani Owner/CTO; gate server-side, bukan hide-only.
- Tanda tangan: PM → **Owner/CTO sign-off** → OwnerRep visual → CTO gate.

### P0-06 — Snapshot approval invoice/payroll

- Command bukti: `grep -rn "snapshot\|approval" database/juara/migrations/ src/lib/juara` → exit **1** (tidak ada snapshot approval); status **NOT-TESTED**. Prasyarat: writer audit di `docs/execution/P0-02_CLOSURE_PLAN.md`.
- Test wajib: before/after snapshot atomik + replay/readback; minimal 3/3 pass, fail 0.
- Screenshot target: `docs/juara/screenshots/P0-06/invoice-snapshot-1440.png`, `.../payroll-snapshot-1024.png`, `.../approval-audit-390.png`.
- Kriteria lulus: snapshot nilai tersimpan atomik saat approval; audit trail lengkap; replay lulus.
- Tanda tangan: PM → OwnerRep → Owner → CTO.

## Urutan eksekusi paket

P0-05 → P0-02 → P0-01 → P0-06 → P0-04 → P0-03 → **verifikasi visual 390/768/1024/1440** → `siap-rilis` → lampu hijau Owner → deploy → smoke produksi.  
Setiap P0: jalankan command → catat exit code → jalankan test → catat pass/fail → capture 4 viewport → isi MANIFEST → kirim OwnerRep → tanda tangan.

## Syarat paket valid

- Command + exit code + angka pass/fail + SHA + `path:baris` + jam `date -Is` wajib ada di MANIFEST tiap P0.
- Screenshot dari app berjalan pada build/commit checkpoint; perubahan kode setelah capture = recapture.
- Status vocabulary: `DONE(scope)`, `COMMITTED`, `NOT-TESTED`, `BUTUH OWNER`. `DONE` saja dilarang.
- Default sebelum tanda tangan: **VISUAL REVIEW PENDING**. Critical/high menghalangi.

## Blocker + pemilik

- 6 P0 Open / NOT-TESTED — Pemilik: PM/JUARA dev lanes (model gratis).
- P0-05 sign-off capability — Pemilik: Owner/CTO.
- Tanda tangan visual — Pemilik: OwnerRep/Owner.
- Gate deploy — Pemilik: CTO/Owner; dilarang deploy/migrasi/restart/order/uang/kredensial tanpa lampu hijau.
