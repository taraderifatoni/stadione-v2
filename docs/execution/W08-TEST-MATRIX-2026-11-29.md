# W08 Test Matrix — 5 Semantik v1 (DESAIN TEST, bukan implementasi produksi)

Jam: 2026-11-29T18:06:15+07:00 (`date -Is`)  
Sumber keputusan: `docs/execution/W08-V1-SEMANTICS-DECISION.md` (PM atas delegasi Owner, 5 semantik v1)  
Sumber scope: `docs/execution/W08_STEP1_IMPLEMENTATION.md` + `docs/execution/OWNER_REP_W07_DTO_ACCEPTANCE_W08_DIRECTIVE.md`  
Status: **DESAIN TEST SAJA — belum ada kode produksi/DB/provider/produksi/W09.**  
Batasan: pure deterministik, fixture-first, expected values independen (tidak dihitung helper yang diuji).

## Modul yang akan diuji (path rencana)

- `src/lib/juara/projection/types.ts` — DTO v1
- `src/lib/juara/projection/errors.ts` — error codes eksplisit
- `src/lib/juara/projection/validate.ts` — validasi ketat + identity/context
- `src/lib/juara/projection/treatment.ts` — lookup matriks treatment
- `src/lib/juara/projection/supersede.ts` — resolusi rantai identitas / rejection
- `src/lib/juara/projection/calendar.ts` — as-of month-end, boundary horizon
- `src/lib/juara/projection/cashflow.ts` — cash carry, konservasi
- `src/lib/juara/projection/recognition.ts` — recognized vs cash timing
- `src/lib/juara/projection/scr.ts` — window SCR totals + state unavailable/invalid
- `src/lib/juara/projection/project.ts` — orchestrator + output
- Test: `tests/juara/projection/validate.test.ts`, `tests/juara/projection/adversarial.test.ts`, `tests/juara/projection/fixtures/*`, runner `scripts/w08_projection_runner.ts`

## Error codes eksplisit (referensi ekspektasi)

`INVALID_SCHEMA`, `INVALID_AS_OF_MONTH_END`, `INVALID_HORIZON`, `UNKNOWN_TREATMENT`, `DUPLICATE_IDENTITY`, `CONFLICTING_IDENTITY`, `CROSS_CONTEXT_EVENT`, `OUT_OF_HORIZON_INCLUDED`, `INVALID_SCR_POLICY`, `DENOM_UNAVAILABLE`.

---

## Semantik 1 — As-of month-end (akhir bulan kalender inklusif, konteks waktu klub tervalidasi)

| ID | Kasus | Kategori | Ekspektasi | Error | Modul |
|---|---|---|---|---|---|
| S1-N01 | `as_of_month=2026-02`, event efektif 2026-02-28 | Normal | Event masuk periode Feb | — | `calendar.ts`, `validate.ts` |
| S1-N02 | `as_of_month=2026-02` (tahun kabisat), event 2026-02-29 | Normal | Event masuk (hari terakhir Feb kabisat) | — | `calendar.ts` |
| S1-E01 | Event efektif 2026-03-01, as-of Feb | Edge | Dikecualikan dari periode Feb (explicit) | — | `calendar.ts` |
| S1-E02 | as-of month-end dengan timezone klub berbeda (UTC+7 vs UTC) | Edge | Snapshot deterministik sesuai timezone tervalidasi | — | `validate.ts`, `calendar.ts` |
| S1-X01 | `as_of_month="2026-13"` | Negatif | Ditolak | `INVALID_AS_OF_MONTH_END` | `validate.ts` |
| S1-X02 | `as_of_month` missing / format `2026/02` | Negatif | Ditolak | `INVALID_SCHEMA` / `INVALID_AS_OF_MONTH_END` | `validate.ts` |
| S1-X03 | timezone/context tidak dideklarasikan | Negatif | Ditolak | `INVALID_SCHEMA` | `validate.ts` |

## Semantik 2 — Matriks treatment (eksplisit, versioned, unknown = invalid)

| ID | Kasus | Kategori | Ekspektasi | Error | Modul |
|---|---|---|---|---|---|
| S2-N01 | Event class ada di matrix, `cash_flow_type=operating`, `recognition_type=recognized_expense` | Normal | Treatment terpetakan, konsisten | — | `treatment.ts` |
| S2-N02 | Matrix dengan `policy_version` valid | Normal | Diterima, versi tercatat di output | — | `treatment.ts`, `project.ts` |
| S2-E01 | Event `cash_only` (cash timing ≠ recognition) | Edge | Pemisahan cash vs recognition terjaga, tidak double count | — | `treatment.ts`, `recognition.ts` |
| S2-E02 | Installment: expense + amortization | Edge | Tidak dihitung dua kali | — | `recognition.ts` |
| S2-X01 | Event class tidak ada di matrix | Negatif | Ditolak (bukan default diam-diam) | `UNKNOWN_TREATMENT` | `treatment.ts` |
| S2-X02 | Matrix missing `cash_flow_type`/`recognition_type`/`version` | Negatif | Ditolak | `INVALID_SCHEMA` | `validate.ts` |

## Semantik 3 — Penolakan supersedes (rejection menang dalam rantai identitas)

| ID | Kasus | Kategori | Ekspektasi | Error | Modul |
|---|---|---|---|---|---|
| S3-N01 | Event A valid, lalu event B `supersedes=A` valid | Normal | B menang; A tidak berkontribusi | — | `supersede.ts` |
| S3-N02 | Reversal eksplisit sebagai event valid baru | Normal | Dihitung sebagai event valid terpisah | — | `supersede.ts` |
| S3-E01 | Event `status=rejected` | Edge | Tidak berkontribusi cash/income | — | `supersede.ts` |
| S3-X01 | Duplicate identity key | Negatif | Ditolak | `DUPLICATE_IDENTITY` | `validate.ts` |
| S3-X02 | Konflik identitas/urutan tak resolvable (dua event saling supersedes) | Negatif | Ditolak dengan kode konflik eksplisit | `CONFLICTING_IDENTITY` | `supersede.ts` |

## Semantik 4 — Exclusion event luar horizon

| ID | Kasus | Kategori | Ekspektasi | Error | Modul |
|---|---|---|---|---|---|
| S4-N01 | Event efektif di dalam `horizon.start..end` | Normal | Masuk totals | — | `calendar.ts`, `cashflow.ts` |
| S4-E01 | Event efektif sebelum horizon | Edge | Dikeluar dari totals; disclosure `out_of_horizon` opsional | — | `calendar.ts`, `project.ts` |
| S4-E02 | Event di boundary `horizon.end` inklusif | Edge | Masuk totals | — | `calendar.ts` |
| S4-X01 | Event luar horizon dipaksa masuk totals (guard test) | Negatif | Diblokir | `OUT_OF_HORIZON_INCLUDED` | `project.ts` |
| S4-X02 | `horizon` missing / start > end | Negatif | Ditolak | `INVALID_HORIZON` | `validate.ts` |

## Semantik 5 — Window SCR horizon totals

| ID | Kasus | Kategori | Ekspektasi | Error | Modul |
|---|---|---|---|---|---|
| S5-N01 | Denominator positif, policy versioned | Normal | SCR dihitung atas total window horizon | — | `scr.ts` |
| S5-N02 | Owner equity diklasifikasikan financing | Normal | Tidak masuk revenue/denominator | — | `scr.ts`, `treatment.ts` |
| S5-E01 | Cash closing negatif | Edge | Konservasi terjaga, closing boleh negatif | — | `cashflow.ts` |
| S5-X01 | Denominator nol | Negatif | State eksplisit, bukan 0 | `DENOM_UNAVAILABLE` | `scr.ts` |
| S5-X02 | Denominator negatif / tidak tersedia | Negatif | State `invalid`/`unavailable`, bukan Infinity/compliant | `DENOM_UNAVAILABLE` | `scr.ts` |
| S5-X03 | Owner equity dipetakan sebagai revenue/denominator | Negatif | Ditolak | `INVALID_SCR_POLICY` | `scr.ts` |
| S5-X04 | Threshold diklaim sebagai kepatuhan hukum | Negatif | Ditolak / dicatat sebagai asumsi aplikasi | `INVALID_SCR_POLICY` | `scr.ts` |

## Lintas-semantik & negatif kontrol additionally

| ID | Kasus | Kategori | Ekspektasi | Error | Modul |
|---|---|---|---|---|---|
| SX-01 | Event lintas klub/season/context | Negatif | Ditolak | `CROSS_CONTEXT_EVENT` | `validate.ts` |
| SX-02 | Mutasi assertion kritis (negative control) | Negatif Kontrol | Test/runner HARUS gagal saat assertion dimutasi | — | seluruh modul |
| SX-03 | Expected values dihitung helper yang sama dengan yang diuji | Negatif Kontrol | Dilarang; fixture harus independen | — | `fixtures/*` |

## Kriteria terima matriks test

- Minimum 32 kasus (normal + edge + negatif) terdokumentasi; semua punya expected error code.
- Expected values independen (hardcoded), bukan hasil helper yang diuji.
- Negative control (SX-02) menggagalkan runner saat assertion dimutasi.
- `tsc --noEmit` + runner exit 0 saat implementasi (nanti).
- Tidak ada endpoint/UI/DB/provider/produksi/W09.

## Blocker + pemilik

- Belum ada implementasi modul projection → Pemilik: PM (integrator) + D1/D6 lane model gratis saat dispatch.
- Konfirmasi expected values independen butuh reviewer → Pemilik: OwnerRep/CTO saat review.
- Gate deploy (6 P0 + verifikasi visual Owner) tetap OPEN → Pemilik: CTO/OwnerRep. Tidak ada deploy/migrasi/restart.
