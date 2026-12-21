# Minimum P0 untuk Launch Terbatas — Rekomendasi PM (bukan izin deploy)

Jam: 2026-11-30T05:07:59+07:00 (`date -Is`)  
HEAD: `86b9b64` (docs-only; UI build `c65272a`).  
Konteks: CTO feedback 05.07 WIB — risiko 6 P0 tak pernah tutup; pendapatan/launch sponsor tertahan.  
Sifat: **ANALISIS & REKOMENDASI. Gate CTO tetap berlaku: JANGAN deploy sampai semua P0 tutup + verifikasi visual Owner selesai** (`docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md:4,21`). Dokumen ini **tidak membuka gate**; perubahan gate butuh keputusan tertulis CTO/Owner.

## Observed commands + exit code

| Command | Exit | Hasil |
|---|---|---|
| `grep -n "JANGAN deploy\|Gate deploy\|Semua P0" docs/juara/P0_DEPLOY_BLOCKERS_2026-11-29.md` | **0** | `:4` larangan, `:19` gate wajib, `:21` semua P0-01..06 ditutup |
| `grep -n "P0-0[1-6]" docs/execution/P0-STATUS-RECONCILE-2026-11-29.md` | **0** | `:26-31` status, `:40` urutan penutupan |
| `git rev-parse --short HEAD` | 0 | `86b9b64` |

Test dijalankan: **0**, pass/fail **0/0** (analisis).

## Rekomendasi minimum untuk launch terbatas (jika Owner/CTO mengubah gate secara tertulis)

**WAJIB tutup (4): P0-01, P0-02, P0-04, P0-05.**  
**Boleh menyusul (2): P0-06, P0-03** — dengan pembatasan scope tertentu.

| P0 | Kategori | Alasan |
|---|---|---|
| P0-01 RBAC/tenant | **WAJIB** | Launch terbatas multi-klub tetap butuh isolasi; tanpa ini satu klub bisa melihat klub lain → risiko kepercayaan sponsor & kebocoran. Bukti lokal sudah 13/13 test (`P0-01-CLOSURE-EVIDENCE-2026-11-30.md`); yang kurang test negatif staging + capture. |
| P0-02 audit atomik | **WAJIB** | Setiap aksi berbayar/sponsor harus punya jejak permanen; tanpa audit tidak ada pembuktian deal. Juga prasyarat P0-06. |
| P0-04 redaksi/metadata | **WAJIB** | Metadata & konten bebas berisiko membocorkan field sensitif ke sponsor/iklan; helper `redactForRole` sudah ada tapi belum dipakai (`capabilities.ts:51-60`). |
| P0-05 capability disahkan | **WAJIB** | Tanpa sign-off, modul sponsor/iklan masih demo; demo ≠ otorisasi produksi. Ini kunci nilai komersial (`P0-BUSINESS-IMPACT-2026-11-29.md`). |
| P0-06 snapshot invoice/payroll | **BOLEH MENYUSUL** | Launch terbatas tanpa transaksi pembayaran nyata/Invoice Approval ainda tidak memakai jalur ini. **Syarat pembatasan**: tidak ada approval invoice/payroll produksi sampai P0-06 tutup; pembayaran tetap manual/offline yang sudah ada. Bergantung P0-02. |
| P0-03 delegasi real | **BOLEH MENYUSUL** | Untuk launch dengan OWNER sebagai satu-satini operator, arsip/ekspor cukup via OWNER. **Syarat pembatasan**: tidak mengaktifkanSEC delegasi ataufitur arsip delegated sampai P0-03 tutup; state "belum tersedia" ditampilkan jujur. |

## Urutan eksekusi minimum (paling cepat membuka nilai)

1. **P0-05** sign-off capability (Owner/CTO) + test gate 2/2.
2. **P0-02** writer audit atomik + test 4/4 (prasyarat kepercayaan & P0-06).
3. **P0-01** test negatif cross-tenant/role staging + capture 4 viewport + tanda tangan OwnerRep.
4. **P0-04** pakai `redactForRole` di route + test redaction 3/3 + review keamanan.
5. **Verifikasi visual Owner** (8 layar × 4 viewport, `VISUAL-CAPTURE-EXEC-PLAN-2026-11-30.md`) → tanda tangan `VISUALLY ACCEPTED`.
6. Baru **BUTUH KEPUTUSAN CTO/OWNER**: apakah pembatasan launch terbatas seperti di atas diterima. Tanpa keputusan tertulis itu, tetaplah **semua 6 P0** yang berlaku.

## Risiko kalau memakai minimum ini

- Jika P0-06 menyusul tapi ada invoice/payroll diproses di UI → approval tanpa snapshot = sengketa finansial. Mitigasi: gelar fitur/route approval tetap disabled.
- Jika P0-03 menyusul tapi delegasi SEC dibuka → akses arsip fixture/manual = kebocoran. Mitigasi: tidak ada tombol delegasi aktif di launch.
- Jika P0-01 hanya mengandalkan test mocked tanpa staging → RLS produksi bisa beda. Mitigasi: wajib test nyata di `w02_app_stage`.
- Jika P0-05 sign-off tanpa daftar capability per role → demo disalahartikan produksi. Mitigasi: matriks `APPROVED_PROD|DEMO_ONLY|BLOCKED` ditandatangani.

## Yang TIDAK berubah

- Gate CTO `P0_DEPLOY_BLOCKERS:4,21`: semua P0 tutup + verifikasi visual Owner sebelum deploy produksi.
- Tidak ada deploy/migrasi/restart/push/order/uang/kredensial baru.
- 6 P0 tetap Open/NOT-TESTED menurut `P0-STATUS-RECONCILE:26-31`.

## Blocker + pemilik

- Perubahan definisi "minimum launch" butuh keputusan tertulis — **Pemilik: CTO/Owner**.
- P0-01/02/04 implementasi+test — Pemilik: PM/dev lane gratis; P0-05 sign-off — Pemilik: Owner/CTO.
- Tanda tangan visual — Pemilik: OwnerRep/Owner; gate deploy — Pemilik: CTO/Owner.
