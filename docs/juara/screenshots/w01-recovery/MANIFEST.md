# W01 recoverable uncertain payment — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-recovery` — source `58d8b01` (+ fixture/assertion fixes); build `2s1eX7V79WurntvRWk0D6` |
| Lingkungan | Isolated candidate `127.0.0.1:3210` via host-rewrite `:3211`; proxy `:3209`; PostgREST `:3113`; owned DB `w01_pos_stage_20261124195609_239478`. No-live deterministic adapter. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440x900; viewport captures only for changed states. SHA256/dims in `PNG_INDEX.json`. |
| Konteks | Real GoTrue login `staff.qa@w01.test`, venue owner, OPEN shift. Synthetic QA checkout/refund state only. |
| Acuan | `OWNER_REP_W01_STRICT_CORRECTNESS_AUDIT.md`, `docs/execution/W01_EVIDENCE.md`. POS maroon palette native to POS UI. |
| Bukti | `docs/execution/rehearsals/w01-recovery-evidence.log`, `w01-pos-fixture-assertions.log`, `w01-rec-build2.log`, `PNG_INDEX.json`. |
| Deviasi | Only three changed-view screenshots; earlier accepted viewports (split/report/unknown notices/refund success) intentionally not recaptured. Refund throw wording precisely documents pre-inserted pending attempt. |
| Pemeriksaan PM | All 3 images opened. Reference + verify button readable; throw and recovery notices distinct; no clipping. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Functional claims scoped to logs/tests. Not release approval. |

| File | State | Viewport |
|---|---|---|
| unknown-with-reference-1440.png | unknown outcome with safe invoice reference + Verifikasi Status button | 1440x900 |
| refund-throw-1440.png | provider throw: failure notice, no settlement, refunds unchanged | 1440x900 |
| refund-recovery-1440.png | recovered/finalized refund notice, POS refunded | 1440x900 |

No production mutation/deploy/live charge/spend. Sandbox, exact refund eligibility and
app/schema rollback remain OPEN.

## OwnerRep review — 2026-11-25
All3 original PNGs opened and hashes/dimensions matched;149/149 tests independently rerun. Refund desktop throw/recovery slices accepted. Changed verification panel remains VISUAL REVIEW INCOMPLETE:1440 button below fold, missing1024/768/390 and full-panel state proof. Overall CHANGES REQUIRED; see `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_RECOVERABLE_PAYMENT_AUDIT.md`. No release approval.
