# P0-02 Closure Plan — Audit belum permanen dan atomik

Jam: 2026-11-29T18:22:57+07:00 (`date -Is`)  
Sumber gate: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:13` (P0-02, Open / NOT-TESTED)  
Status: **RENCANA SAJA — tanpa ubah kode produksi, tanpa deploy/migrasi/restart.**

## Temuan akar (path:baris, terverifikasi baca-saja)

- `database/juara/migrations/20261123000004_juara_projections_audit.sql:27` — tabel `juara_audit_logs` dibuat (kolom `club_id`, `actor_user_id`, `action`, `target_table`, `target_id`, `created_at`).
- `:36` — index `idx_juara_audit_logs_club`.
- `:39` — RLS diaktifkan.
- `:46` — policy awal `FOR ALL` (desain lama; sudah diganti M-14).
- `database/juara/migrations/20261124000014_juara_action_policies.sql:30-33` — policy diganti jadi **SELECT-only** untuk `authenticated`.
- `:35-45` — helper `juara_can_edit` (SECURITY DEFINER).
- `:48-76` — RPC `juara_insert_playbook`; `:80+` — RPC `juara_set_vision_draft`.
- **GAP INTI:** `grep -rn "INSERT INTO juara_audit_logs" database/juara/migrations/ src/lib/juara src/app/api/juara` → **exit code 1 (tidak ada penulis audit sama sekali)**. Tabel ada, RLS ada, tetapi tidak ada writer server-side yang mengaitkan aksi kritikal dengan audit atomik.
- Bukti parsial existing: `docs/juara/UAT_M14_M16_EVIDENCE.md:32` (revision counter CAS = audit trail, bukan audit permanen); `docs/juara/rehearsal-logs/http-cas.log:24` (`juara_audit_logs:SELECT …`).

## Rencana teknis penutupan (tanpa kode produksi sekarang)

1. **Definisikan daftar aksi kritikal yang wajib diaudit** — playbook insert/approve, vision draft/approve, delegasi revoke/expire, export, dan approval invoice/payroll (terkait P0-06). Pemilik: PM + OwnerRep.
2. **Writer audit atomik** — buat fungsi `SECURITY DEFINER` (mis. `juara_write_audit(...)`) yang dipanggil **di dalam transaksi RPC yang sama** dengan aksi kritikal; bukan insert terpisah oleh client. Wajib mengisi `actor_user_id` dari `auth.uid()`, `club_id` dari membership (bukan request), `action`, `target_table`, `target_id`, `created_at`.
3. **Append-only** — cabut hak UPDATE/DELETE pada `juara_audit_logs` untuk `authenticated`/`service_role`; hanya INSERT lewat fungsi di atas + SELECT untuk pembacaan berizin.
4. **Idempotensi & retry** — gunakan kunci deterministik (mis. kombinasi `club_id + action + target_id + revision/version`) agar retry tidak menggandakan baris; transaksi yang gagal tidak meninggalkan audit yatim.
5. **Redaksi berbasis peran** — field sensitif tidak ditaruh di `action`/`target_id` plaintext; sesuaikan dengan P0-04.
6. **Uji kegagalan** — inject error setelah audit insert sebelum commit aksi → audit ikut rollback; inject error setelah commit → audit tetap ada; retry → tidak duplikat.

## Bukti staging yang dibutuhkan

| Bukti | Cara | Kriteria |
|---|---|---|
| Daftar aksi kritikal + mapping | dokumen keputusan PM/OwnerRep | semua aksi v0.2.1 terpetakan |
| Diff policy/RPC | `git diff` worktree PM | writer audit ada di dalam RPC; SELECT-only tetap; append-only |
| Test atomik | test negatif/positif (node:test / SQL staging) | **pass/fail tercatat**, retry tidak duplikat |
| Readback staging | query `juara_audit_logs` di `w02_app_stage` (read-only) | baris audit sesuai aksi, actor/club benar |
| Failure injection | log retry/rollback | audit tidak ganda/hilang |
| Cross-tenant denial | uji role/tenant lain | audit dan aksi ditolak |
| Screenshot visual | app berjalan 1440/1024/768/390 + metadata | reviewer OwnerRep buka & setujui |

## Kriteria tutup P0-02

- Setiap aksi kritikal menghasilkan **tepat satu** baris audit, atomik dengan aksinya.
- Tidak ada client/service role yang bisa UPDATE/DELETE audit; append-only terverifikasi.
- Retry/failure test lulus; tidak ada orphan/duplikat audit.
- Isolasi tenant & redaksi peran lulus (terkait P0-01/P0-04).
- Bukti staging + verifikasi visual Owner lengkap; CTO mencatat status tutup.

## Urutan penutupan

1. P0-05 (paling murah, sudah ada rencana) → 2. **P0-02 (rencana ini)** → 3. P0-01 → 4. P0-06 → 5. P0-04 → 6. P0-03.  
Catatan: P0-02 harus sebelum P0-06 karena snapshot approval butuh writer audit atomik; sesudah P0-05 karena capability gate menentukan aksi mana yang disahkan.

## Angka/test checkpoint ini

- Test dijalankan: **0** (dokumen rencana; tidak ada kode produksi). pass/fail = **0/0**.
- Bukti perintah: `grep -rn "INSERT INTO juara_audit_logs" ...` → exit **1** (tidak ada writer).
- Gate deploy tetap: **6 P0 Open**, UI v0.2.1 belum live, JANGAN deploy sampai P0 tutup + verifikasi visual Owner.

## Blocker + pemilik

- Tidak ada writer audit atomik — Pemilik: PM / JUARA dev lane (model gratis).
- Keputusan daftar aksi kritikal + redaksi — Pemilik: OwnerRep / CTO.
- Eksekusi staging & verifikasi visual — Pemilik: PM + OwnerRep.
- Deploy produksi **dilarang** tanpa lampu hijau — Pemilik: CTO/Owner.
