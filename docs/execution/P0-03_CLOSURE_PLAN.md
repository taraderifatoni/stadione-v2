# P0-03 Closure Plan — Delegasi masih fixture SEC + status manual

Jam: 2026-11-29T18:26:24+07:00 (`date -Is`)  
Sumber gate: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:14` (P0-03, Open / NOT-TESTED)  
Status: **RENCANA SAJA — tanpa deploy/migrasi/restart/kode produksi sekarang.**

## Temuan akar (path:baris, terverifikasi baca-saja)

- `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:14` — deskripsi P0-03 dan kriteria tutup (delegasi real/DB policy, lifecycle aktif/revoked/expired diuji, bukti staging).
- `docs/juara/UIUX_HANDOFF_STATUS.md:37` — keputusan 02 A: master/arsip + metadata + ekspor hanya OWNER **atau satu delegasi aktif sesuai cakupan**.
- `src/lib/juara/capabilities.ts:18-38` — matrix capability statis per role (OWNER/CEO/SD/COACH/FIN/SEC); `:40-42` fungsi `can()`; tidak ada entri delegasi.
- `database/juara/migrations/20261123000001_juara_tenant_identity.sql:16-20` — tabel `juara_club_members` hanya `user_id, club_id, role, created_at`; **tidak ada kolom `delegation_scope`, `delegation_status`, `valid_from`, `valid_until`, `revoked_at`**.
- `docs/juara/design/chatgpt/deliverables/v0.2.1/prototype.html` — variabel JS `deleg='active'`, `scope='all'`, tombol `setDeleg('active'|'revoked'|'expired')` = **fixture SEC + status manual di memori**.
- Perintah + exit code: `grep -rn "deleg" database/juara/migrations/ src/lib/juara/` → **exit 1** (tidak ada implementasi delegasi di DB maupun library).
- Test dijalankan checkpoint ini: **0**; pass/fail **0/0** (rencana).

## Rencana teknis penutupan

1. **Model data delegasi (rencana, bukan apply sekarang)** — tambah tabel/field delegasi: `club_id`, `from_user_id` (OWNER), `to_user_id` (satu anggota aktif), `scope` (cakupan klub/period), `status` (`ACTIVE|REVOKED|EXPIRED`), `valid_from`, `valid_until`, `revoked_at`, `created_at`. Constraint: **maksimal satu ACTIVE per club+scope+period**.
2. **Aturan tidak boleh** — delegasi tidak boleh memberi hak: approve visi, baca equity, Club Pulse, atau memperluas capability sendiri; tidak boleh self-approval; revocation/expiry langsung berlaku pada list/detail/export/metadata.
3. **Kebijakan server-side** — helper `SECURITY DEFINER` (mis. `juara_active_delegation(p_uid, p_club, p_scope)`) dipakai oleh RPC/read policy, bukan oleh UI; hapus ketergantungan pada variabel `deleg` prototype.
4. **Capability gate** — integrasikan dengan `src/lib/juara/capabilities.ts:25-42`: hasil `can()` untuk aksi arsip/ekspor/metadata harus menggabungkan role **atau** delegasi aktif yang sah, dengan audit (terkait P0-02).
5. **UI jujur** — tiga state wajib: `no-access`, `revoked`, `expired` sesuai desain v0.2.1; label `DATA CONTOH` bila memakai fixture.
6. **Test lifecycle** — aktif → akses arsip/metadata/ekspor berhasil; scope tidak cocok → ditolak; revoked → ditolak seketika; expired (lewat `valid_until`) → ditolak; cross-tenant → ditolak; OWNER tidak bisa mendelegasikan hak terlarang.

## Test yang harus dibuat (saat implementasi)

| ID | Kasus | Ekspektasi |
|---|---|---|
| D-01 | satu ACTIVE delegasi, scope cocok | akses arsip/metadata/ekspor allowed |
| D-02 | scope tidak cocok | denied |
| D-03 | status REVOKED | denied seketika (list/detail/export/metadata) |
| D-04 | status EXPIRED (valid_until terlampaui) | denied |
| D-05 | dua ACTIVE pada club+scope+period yang sama | ditolak oleh constraint |
| D-06 | delegasi mencoba approve visi / baca equity / Club Pulse | denied |
| D-07 | delegasi mencoba memperluas scope sendiri | ditolak + audit |
| D-08 | cross-tenant / bukan anggota klub | denied |
| D-09 | OWNER cabut delegasi | audit tercatat, akses langsung hilang |

## Bukti staging yang dibutuhkan

- Query read-only ke `w02_app_stage` untuk state delegasi (aktif/revoked/expired) + hasil RPC allowed/denied.
- Log test D-01..D-09 dengan pass/fail + exit code.
- Diff policy/RPC: helper delegasi dipakai server-side, bukan UI.
- Screenshot state `no-access`/`revoked`/`expired` pada app berjalan 1440/1024/768/390 + metadata commit/env/route.
- Baris audit per perubahan status delegasi (terkait P0-02).

## Kriteria tutup P0-03

- Tidak ada lagi `deleg` fixture/manual di jalur produksi; delegasi bersumber data/DB policy.
- Lifecycle aktif/revoked/expired dan scope enforcement teruji (D-01..D-09 lulus).
- Hak terlarang (visi approve, equity, Club Pulse, self-expansion) tidak bisa diperoleh delegasi.
- Revocation/expired langsung berlaku pada list/detail/export/metadata.
- Bukti staging + review visual Owner lengkap.

## Urutan penutupan

P0-05 → P0-02 → P0-01 → P0-06 → P0-04 → **P0-03**.  
Catatan: P0-03 setelah P0-02 karena setiap perubahan status delegasi butuh audit atomik; setelah P0-01 karena tenant isolation prerequisite.

## Blocker + pemilik

- Tidak ada model/data delegasi di DB/library (grep exit 1) — Pemilik: PM / JUARA dev lane (gratis) saat implementasi di worktree.
- Konfirmasi aturan "satu delegasi aktif per scope/period" + hak terlarang — Pemilik: Owner/CTO + OwnerRep.
- Eksekusi staging & verifikasi visual — Pemilik: PM + OwnerRep.
- Deploy produksi dilarang tanpa lampu hijau — Pemilik: CTO/Owner.
