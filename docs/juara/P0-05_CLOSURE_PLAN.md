# P0-05 Closure Plan — Capability tambahan belum disahkan untuk produksi

Tanggal: 2026-11-29 WIB  
P0 sumber: `docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md` (P0-05, Open)  
Status: **PLAN ONLY** — tidak ada deploy/migrasi/restart.

## Kenapa dipilih sebagai P0 termurah ditutup

P0-05 adalah gap governance+gate: "capability tambahan belum disahkan untuk produksi". Dibanding P0-01/02/06 yang butuh perubahan data-path/audit atomik mendalam, P0-05 dapat ditutup dengan artefak keputusan, matriks capability, pemisahan demo vs produksi, dan test gate — dengan ketergantungan utama pada persetujuan Owner/CTO.

## Rencana teknis penutupan

1. **Inventaris capability v0.2.1**  
   - Sumber: `docs/juara/design/chatgpt/deliverables/v0.2.1/`, `docs/juara/UIUX_HANDOFF_STATUS.md`, route/CTA di `src/app/juara`.  
   - Keluaran: tabel `capability_id, nama, surface, role, status(demo/production-candidate/blocked), owner_decision, evidence`.

2. **Pisahkan capability demo vs produksi**  
   - Tandai capability demo-only secara eksplisit (UI label + server guard + config).  
   - Default: capability non-disahkan = disabled/hidden + server deny.

3. **Gate server-side**  
   - Tambah/rapikan policy map capability per role/tenant.  
   - Semua endpoint/UI action yang terpengaruh memeriksa policy; tidak mengandalkan hide-only.

4. **Persetujuan Owner/CTO**  
   - Paket keputusan: matriks capability + risiko + rekomendasi.  
   - Owner/CTO menandai tiap capability: `APPROVED_PROD` / `DEMO_ONLY` / `BLOCKED`.

5. **Verifikasi staging**  
   - Test positif/negatif per role/tenant/capability.  
   - Screenshot/evidence app berjalan untuk state allowed/denied/demo-only.

## Bukti yang harus dikumpulkan

| Bukti | Kriteria |
|---|---|
| Matriks capability v0.2.1 | Semua capability terdaftar, tidak ada "unknown". |
| Keputusan Owner/CTO | Tiap capability punya status keputusan tertulis + tanggal. |
| Diff/code review gate | Server-side check ada; UI hide bukan satu-satunya kontrol. |
| Test hasil | Negatif: capability non-disahkan ditolak server; Positif: capability disahkan bekerja untuk role sah. |
| Staging evidence | Screenshot 1440/1024/768/390 untuk state kunci + metadata commit/env/route. |
| Log audit akses ditolak | Denied action tercatat sesuai policy (terkait P0-02, tapi bukti minimal dicatat). |

## Kriteria penutupan P0-05

- Tidak ada capability tambahan aktif di produksi tanpa status `APPROVED_PROD`.
- Capability demo terlabel jelas dan tidak dapat dipakai sebagai otorisasi produksi.
- Server-side gate lulus uji negatif.
- Owner/CTO sign-off terdokumentasi.

## Blocker + pemilik

- **Keputusan persetujuan capability** — Pemilik: Owner/CTO.
- **Inventaris + implementasi gate + test** — Pemilik: PM/JUARA dev lane.
- **Bukti staging/visual** — Pemilik: PM + OwnerRep (verifikasi visual).
