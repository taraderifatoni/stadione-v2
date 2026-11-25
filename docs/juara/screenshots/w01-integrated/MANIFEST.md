# W01 integrated pinned journey — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-pinned-integrated-journey` — source `638b05f`, tree `e6ac683…`, runner `8c71519…`, BUILD_ID `Vyl6RRktS2oUzaAamB-I6`, artifact `40423924…` |
| Lingkungan | Owned disposable DB `w01_pos_stage_20261124235107_334965` with exact owner/DB bindings; isolated Auth/REST, guarded stub provider, loopback candidate :3210 via POS :3211 and JUARA :3217. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + 390 full-page where relevant. PNG_INDEX has SHA256/dimensions and pin metadata (16/16). |
| Konteks | Real synthetic QA sessions: JUARA OWNER (`owner.qa@juara.test`), SPORTING_DIRECTOR (`sd.qa@juara.test`), other-tenant OWNER, POS staff (`staff.qa@w01.test`). No live provider. |
| Bukti | `docs/execution/rehearsals/pinned-journey/evidence.log`, `pin.json`, `juara-owner-api.json`, `juara-sd-api.json`, `juara-tenant-rls.txt`, `pos-refund-finalize.json`, `state-check.log`, `stub-ledger.jsonl`. |
| Pemeriksaan PM | All 16 images opened. Owner equity visible and saved; SD finance view excludes equity; POS pending invoice and REFUND/NET report readable at four widths with mobile full-page. No clipping of actionable controls. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Integrated smoke only; not release approval and not a relabel of historical accepted PNGs. |

| File | State | Viewport |
|---|---|---|
| juara-owner-equity-1440/1024/768/390.png + 390-full | owner equity after save/reload/restore | four widths + full |
| juara-sd-finance-excluded-1440.png | SD view without equity, owner finance preserved | 1440 |
| pos-pending-1440/1024/768/390.png + 390-full | checkout pending invoice, no false settlement | four widths + full |
| pos-report-1440/1024/768/390.png + 390-full | settled gross/refund/NET and REFUND label | four widths + full |

Provider sandbox/idempotency, named incident owner, verifiable W02 pin, production verification and release remain OPEN.

## OwnerRep review — 2026-11-25
All16 actual PNGs opened and hashes verified16/16. Scoped layout/state PASS for Owner equity, SD exclusion, POS pending/report. Integrated closure CHANGES REQUIRED: least-privilege fixture, actual conflict/local-restore and unknown-response UI journeys, reproducible artifact manifest. Existing API PUT is not UI restore evidence. See main docs/execution/OWNER_REP_PINNED_INTEGRATED_JOURNEY_AUDIT.md. No release approval.
