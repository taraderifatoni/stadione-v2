# P0-05 Sign-off Pack — Capability Tambahan (untuk Owner/CTO)

Jam: 2026-11-30T06:23:21+07:00 (`date -Is`)  
Status: **BUTUH OWNER / CTO — BELUM DISETUJUI.** Tidak ada tanda tangan, tidak ada klaim approved.  
Sumber: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:16`, `docs/juara/P0-05_CLOSURE_PLAN.md`, `src/lib/juara/capabilities.ts:18-42`.  
Gate CTO: JANGAN deploy sampai P0-01, P0-02, P0-04, P0-05 tutup + verifikasi visual Owner.

## Kapabilitas yang perlu diputuskan

Matrix aktual (`src/lib/juara/capabilities.ts:25-38`), 12 capability:

| Capability | Role saat ini (code) | Rekomendasi PM | Keputusan Owner/CTO |
|---|---|---|---|
| `squad.read` | OWNER,CEO,SD,COACH,FIN,SEC | APPROVED_PROD | ______ |
| `squad.edit` | OWNER,SD,COACH | APPROVED_PROD | ______ |
| `salary.read` | OWNER,CEO,FIN | APPROVED_PROD (terkait P0-04 redaction) | ______ |
| `pnl.read` | OWNER,CEO,FIN | APPROVED_PROD (terkait P0-04) | ______ |
| `playbook.read` | OWNER,CEO,SD,COACH,FIN,SEC | APPROVED_PROD | ______ |
| `playbook.create` | OWNER,CEO,SD | APPROVED_PROD | ______ |
| `playbook.edit` | OWNER,CEO,SD | APPROVED_PROD | ______ |
| `playbook.activate` | OWNER | APPROVED_PROD | ______ |
| `finance.clearance` | FIN | APPROVED_PROD | ______ |
| `member.invite` | OWNER,CEO | DEMO_ONLY (route 501, SEC-02 belum ada) | ______ |
| `member.roleChange` | OWNER | APPROVED_PROD | ______ |
| `export.standard` | OWNER,CEO,SD,FIN | APPROVED_PROD dengan syarat P0-04 + P0-02 | ______ |

Capability **usulan/demo v0.2.1 yang belum ada di matrix dan harus ditandai DEMO_ONLY / BLOCKED** (sumber `docs/juara/design/chatgpt/deliverables/v0.2.1/README.md:15`): `task.*`, travel/finance addendum (Treasury/AP/Payroll), delegasi SEC fixture, Club Pulse, notifikasi eksternal, approval invoice/payroll (P0-06). Tidak boleh aktif di produksi tanpa keputusan tertulis.

## Risiko

- Demo capability disangka produksi → otorisasi palsu, sponsor/iklan salah "$approval".
- Redaksi belum dipakai (P0-04) → field sensitif bocor ke role non-berhak.
- Audit belum atomik (P0-02) → denied action tidak tercatat.
- `member.invite` masih 501; jangan dijanjikan ke klub.

## Bukti teknis yang SUDAH ada (bukan persetujuan)

- `src/lib/juara/capabilities.ts:25-42` — matrix + `can()`; `:51-60` `redactForRole`.
- `src/lib/juara/server/authz.ts:31-58` — `requireCapability`: session → membership → capability, clubId dari DB.
- `src/app/api/juara/v1/members/invite/route.ts:22` — 501 `NOT_IMPLEMENTED`.
- Worktree P0-04 `p0-04-redact-20261130` — `redactedJson` dipakai di response API; test 78/78, tsc exit 0 (lihat dokumen implementasi P0-04).
- P0-01/P0-02 kode ada di worktree terpisah, **belum diintegrasikan** ke main (CTO review urutan integrasi).

## Ruang tanda tangan (isi oleh Owner/CTO)

```
Keputusan: [ ] SETUJU matrix di atas dengan catatan ____________________
           [ ] TOLAK / BUTUH REVISI: ___________________________________
Status per capability: APPROVED_PROD | DEMO_ONLY | BLOCKED (isi kolom di tabel)
Nama: ____________________  Peran: Owner / CTO  Tanggal: __________  Jam (date -Is): __________
Tanda tangan: ________________________________________________________
```

**Sebelum baris di atas diisi, status P0-05 = `BUTUH OWNER` dan gate deploy tetap tertutup.**

## Blocker + pemilik

- Tanda tangan capability — Pemilik: Owner/CTO.
- Bukti staging allowed/denied per capability — Pemilik: PM (setelah integrasi worktree disetujui CTO).
- Verifikasi visual — Pemilik: OwnerRep/Owner.
