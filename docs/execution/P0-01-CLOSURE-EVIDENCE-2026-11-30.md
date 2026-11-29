# P0-01 Closure Evidence — RBAC & Isolasi Data Klub

Jam: 2026-11-30T05:03:19+07:00 (`date -Is`)  
Status: **PARTIAL — bukti test lokal kuat, staging/v0.2.1 visual belum; TIDAK ditutup.**  
HEAD: `3d9204b` (docs-only sejak `c65272a`; UI build tidak berubah).  
Sumber gate: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:12` (P0-01 Open), `docs/execution/P0-STATUS-RECONCILE-2026-11-29.md:26` (PARTIAL/NOT-TESTED).  
Konteks komersial: 6 P0 menahan launch & sponsor; gate **TIDAK dibuka** (CTO 30 Nov 05.02 WIB).

## Observed commands + exit code

| # | Command | Exit | Hasil |
|---|---|---|---|
| C1 | `export PATH=/home/taradfs/.nvm/versions/node/v24.16.0/bin:$PATH; node --experimental-strip-types --test tests/juara/rbac.test.ts tests/juara/authz.test.ts tests/juara/capabilities.test.ts` | **0** | **tests 13, pass 13, fail 0, cancelled 0, skipped 0** (584.9 ms) |
| C2 | `grep -n "test(" tests/juara/rbac.test.ts` | 0 | `:6,15,23` — 3 test RBAC |
| C3 | `grep -n "test(\|club\|FORBIDDEN\|NO_CLUB" tests/juara/authz.test.ts` | 0 | `:20` 401, `:26` 403 NO_CLUB, `:32` Head Coach ditolak, `:41` club_id dari membership `club-9`, `:53` role unknown ditolak |
| C4 | `grep -n "CREATE POLICY\|USING\|WITH CHECK" database/juara/migrations/20261124000014_juara_action_policies.sql` | 0 | `:7,11,15,19,23,27` — policy SELECT-only dengan `juara_current_club_id()` |

## Path:baris bukti implementasi (terverifikasi)

- `src/lib/juara/server/authz.ts:27-30` — komentar eksplisit: "Does not trust a club_id from the request"; `:31-58` `requireCapability()` session → membership → capability, clubId dari `data.club_id` (`:57`), denial codes 401/403 (`:37,51,54`).
- `src/lib/juara/server-auth.ts:23-46` — resolusi membership dari `auth.user.id`, bukan request.
- `src/app/api/juara/v1/clubs/me/route.ts:13-18` — query klub dengan `.eq("id", res.membership.clubId)`.
- `src/app/api/juara/v1/playbooks/export/route.ts:5,9-10` — `requireCapability(supabase, "export.standard")` sebelum generate PDF.
- `database/juara/migrations/20261124000014_juara_action_policies.sql:7-32` — RLS SELECT-only untuk semua `juara_*` berbasis `juara_current_club_id()`.
- `tests/juara/authz.test.ts:41-48` — test Owner lolos dengan `clubId = club-9` (dari membership, bukan payload).
- `tests/juara/capabilities.test.ts:30-34` — Secretary hanya baca; `:36-51` redaksi DTO (terkait P0-04, bukan pengganti).

## Test yang SUDAH lulus (lokal)

- 13/13 pass, 0 fail (C1) — mencakup: tanpa sesi → 401, tanpa klub → 403 NO_CLUB, Head Coach tidak bisa activate playbook, role tidak dikenal ditolak, club_id berasal dari membership, capability per role, redaksi DTO.
- Catatan jujur: test ini **mocked fakeClient** (`tests/juara/authz.test.ts:5`) — bukan bukti RLS/PostgREST produksi, dan bukan bukti v0.2.1 live.

## Bukti yang MASIH dibutuhkan untuk tutup

| Bukti | Status | Pemilik |
|---|---|---|
| Test negatif cross-tenant nyata (klub A mencoba baca/mutasi klub B) via PostgREST/RLS di staging | **NOT-TESTED** | PM/dev lane |
| Test role nyata (SD/SEC/Coach) pada endpoint v0.2.1, bukan fakeClient | **NOT-TESTED** | PM/dev lane |
| Readback `juara_club_members` + policy inventory di `w02_app_stage` (read-only) | **NOT-TESTED** | PM |
| Screenshot app berjalan 1440/1024/768/390: allowed + denied, metadata commit/env/route | **NOT-CAPTURED** | PM |
| Tanda tangan `VISUALLY ACCEPTED` per screenshot | **BELUM ADA** | OwnerRep/Owner |

Target screenshot: `docs/qa/screenshots/v0.2.1-capture/P0-01-owner-allowed-1440.png`, `.../P0-01-foreign-denied-1440.png`, `.../P0-01-denied-mobile-390.png` (manifes di `docs/qa/OWNER-SIGNOFF-PACK-2026-11-29.md`). Screenshot prototipe dilarang (`docs/VISUAL_ACCEPTANCE_STANDARD.md:30-31`).

## Kriteria tutup P0-01

- Server-side RBAC + tenant isolation berlaku di semua endpoint/UI v0.2.1; `club_id` tidak pernah dipercaya dari request.
- Negatif test nyata lintas tenant & per role lulus (pass ≥ 1, fail 0) di staging.
- Akses ditolak tercatat di audit (terkait P0-02).
- Screenshot app berjalan pada 4 viewport + tanda tangan OwnerRep/Owner lengkap.

## Kriteria `DONE(scope)` vs `Closed`

`DONE(scope)`: 13/13 unit test lokal hijau + path:baris di atas terverifikasi.  
`Closed`: **belum** — butuh staging + capture + tanda tangan. Tidak boleh dinaikkan hanya karena unit test hijau (SOP `DONE` vs `NOT-TESTED`, `VISUAL_ACCEPTANCE_STANDARD.md:11-15`).

## Blocker + pemilik

- Staging cross-tenant/role test belum — Pemilik: PM/JUARA dev lane (model gratis).
- Capture + MANIFEST — Pemilik: PM; tanda tangan visual — Pemilik: OwnerRep/Owner.
- 6 P0 gate tetapOPEN — Pemilik: CTO/Owner; **JANGAN deploy** tanpa lampu hijau.
