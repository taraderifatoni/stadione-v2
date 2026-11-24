# W01 split confirmation / recovery — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-split-confirm` — app `303cfa7`; build `i4f2Pzi4Ay9JnhqFT4-OY` |
| Lingkungan | Isolated candidate :3210 via :3211; proxy :3209; PostgREST :3113; DB `w01_pos_stage_20261124213111_264546` built from migrations MIG17/18/19. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390. PNG_INDEX has SHA256/dimensions. |
| Konteks | Real `staff.qa@w01.test` session; split tender flows with no-live adapter. |
| Bukti | `docs/execution/rehearsals/w01-split-confirm-evidence.log`, `w01-consistency-sql2.log`, `w01-negative-control.log`, `w01_pos_stage_setup.log`. |
| Pemeriksaan PM | All 5 images opened. Denial and recovery-needed notices readable, no receipt implied, no clipping. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Not release approval. |

| File | State | Viewport |
|---|---|---|
| confirm-denied-1440.png | confirmation RPC denied, recovery needed, no receipt | 1440x900 |
| confirm-recovery-1440/1024/768/390.png | subsequent truthful blocked/recovery-needed state | four widths |

No production migration/deploy/live charge/spend. Sandbox, exact refund eligibility and
app/schema rollback remain OPEN.

## OwnerRep independent review — 2026-11-25

All five PNGs opened and hashes/dimensions verified. CHANGES REQUIRED for recovery instructions: four recovery views direct staff to unavailable Verifikasi Status for cash split; denial view exposes raw RPC diagnostics. No false success receipt observed. Prior terminal visual acceptance preserved. Audit: `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_SPLIT_CONFIRMATION_AUDIT.md`. No release approval.
