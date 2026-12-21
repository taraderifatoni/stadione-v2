# W08 Step 1 — Implementation Plan (CP-A: Types + Validate + Errors)

Tanggal: 2026-11-29 WIB  
Sumber keputusan: `docs/execution/W08-V1-SEMANTICS-DECISION.md` (5 semantik v1, PM atas delegasi Owner)  
Status: **PLAN ONLY — belum ada kode produksi.**  
Batasan: pure deterministic, no DB/provider/produksi/W09, no route/UI.

## Tujuan Step 1

Membekukan kontrak DTO v1, validator ketat, dan error codes eksplisit agar CP-B/C/D/E punya fondasi deterministik. Semua 5 semantik v1 harus tercermin di tipe/validasi, bukan di asumsi implisit.

## File yang akan disentuh (rencana)

| File | Aksi | Tujuan |
|---|---|---|
| `src/lib/juara/projection/types.ts` | create | DTO v1: input, event, policy, treatment matrix, SCR policy, result, disclosure. |
| `src/lib/juara/projection/errors.ts` | create | Error codes/names eksplisit (invalid/unsupported/conflict/unavailable). |
| `src/lib/juara/projection/validate.ts` | create | Strict validation: schema, identity, club/season/context, as-of month-end, horizon, matrix presence, duplicate/conflict. |
| `tests/juara/projection/fixtures/*.ts` | create | Hardcoded fixtures independen. |
| `tests/juara/projection/validate.test.ts` | create | Unit tests validator. |
| `tests/juara/projection/adversarial.test.ts` | create | Negative/adversarial cases. |

Tidak menyentuh: DB, API route, UI, provider, payment, produksi, W09.

## Fungsi/kontrak (rencana)

- `validateProjectionInputV1(input: unknown): Result<ProjectionInputV1, ProjectionValidationError[]>`
- `validateTreatmentMatrixV1(matrix: unknown): Result<TreatmentMatrixV1, ...>`
- `validateProjectionEventV1(event: unknown, ctx): Result<ProjectionEventV1, ...>`
- `normalizeIdentityKey(event): string` — deterministik, menolak duplicate/conflict yang tidak resolvable.
- Error codes minimal: `INVALID_SCHEMA`, `INVALID_AS_OF_MONTH_END`, `INVALID_HORIZON`, `UNKNOWN_TREATMENT`, `DUPLICATE_IDENTITY`, `CONFLICTING_IDENTITY`, `CROSS_CONTEXT_EVENT`, `OUT_OF_HORIZON_INCLUDED` (guard), `INVALID_SCR_POLICY`, `DENOM_UNAVAILABLE`.

## Kasus uji (Step 1)

| ID | Semantik | Kasus | Hasil diharapkan |
|---|---|---|---|
| T1-01 | as-of month-end | `as_of_month` valid (YYYY-MM), snapshot end-of-month inklusif | accepted |
| T1-02 | as-of month-end | event effective_date > as-of month-end | excluded/rejected by rule (explicit) |
| T1-03 | matriks treatment | event class tidak ada di matrix | `UNKNOWN_TREATMENT` explicit error |
| T1-04 | matriks treatment | matrix missing version/cash_flow_type/recognition_type | `INVALID_SCHEMA` |
| T1-05 | supersedes | rejected/superseded event dalam rantai identitas sama | event tidak berkontribusi; valid terbaru menang |
| T1-06 | supersedes | konflik identitas/urutan tak resolvable | `CONFLICTING_IDENTITY` |
| T1-07 | luar horizon | event di luar horizon | excluded from totals; boleh disclosure out_of_horizon |
| T1-08 | luar horizon | horizon boundary invalid/missing | `INVALID_HORIZON` |
| T1-09 | SCR window | denom zero/negatif/unavailable | state `unavailable`/`invalid`, bukan 0/Infinity |
| T1-10 | SCR window | owner equity diklasifikasikan revenue/denom | `INVALID_SCR_POLICY` |
| T1-11 | umum | duplicate identity | `DUPLICATE_IDENTITY` |
| T1-12 | umum | cross club/season/context | `CROSS_CONTEXT_EVENT` |

## Kriteria terima Step 1

- Semua tipe v1 terdokumentasi dan strict (no `any` untuk input domain).
- Validator menolak input tidak valid dengan error code eksplisit.
- 12 kasus uji minimum hijau; negative controls gagal saat assertion dimutasi.
- `tsc --noEmit` dan test suite projection lulus di worktree PM bersih.
- Tidak ada route/UI/DB/provider/produksi/W09.

## Bukti yang harus dikumpulkan saat implementasi

- Log test/tsc dengan exit code.
- Daftar fixture + expected values independen.
- Diff scope hanya file projection/test.
