# W01 POS final bounded package — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-final-journey` — source `67808dbc6ca94f874645fd8e858c18dbdedab5ed`; build `4LXv0mlUrKtpSij8K7A0t` |
| Lingkungan | Isolated candidate `127.0.0.1:3210` via host-rewrite `:3211`; proxy `:3209`; PostgREST `:3113`; owned DB `w01_pos_stage_20261124190439_226672` with MIG16 ACLs. No-live deterministic adapter. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440x900/1024x768/768x1024/390x844 + 390x984 full-page. SHA256/dims/mtime in `PNG_INDEX.json`; exact wall-clock times not invented. |
| Konteks | Real GoTrue login `staff.qa@w01.test`, venue owner, OPEN shift. Synthetic DOKU/split/pending/failed rows; no real payment data. |
| Acuan | `OWNER_REP_W01_POS_REWORK_AUDIT.md`, `docs/execution/W01_EVIDENCE.md`. POS maroon/dark palette is native POS UI. |
| Bukti | `docs/execution/rehearsals/w01-final-evidence.log`, `w01_pos_stage_setup.log`, `w01-pos-fixture-assertions.log`, `w01-final-build2.log`, `PNG_INDEX.json`. |
| Deviasi | One refund failure surfaced HTTP500 from an unhandled provider-status throw (shown as failure, no local write); route translation remains OPEN. Fresh UI success-message capture not obtained; classification covered by unit tests. Misleading success captures removed, not relabelled. |
| Pemeriksaan PM | All 16 images opened. Walk-in has no DOKU at every width; insert failure shows no receipt; unknown checkout message at every width; report shows gross450k/refund150k/net300k with pending/failed excluded and actual split row; mobile full-page contains lower content. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Functional claims scoped to sanitized logs/tests. Not release approval. |

| File | State | Viewport |
|---|---|---|
| walkin-no-doku-1440/1024/768/390.png | Walk-in payment methods without DOKU | four widths |
| walkin-insert-failure-1440.png | failed insert -> no receipt | 1440x900 |
| checkout-unknown-1440/1024/768/390.png | unknown-outcome message, no receipt | four widths |
| report-mixed-1440/1024/768/390.png + -390-full.png | gross450k/refund150k/net300k, pending+failed excluded, split row | four widths + 390x984 |
| refund-pending-1440.png / refund-failure-1440.png | pending / failure notices, no local write | 1440x900 |

No production deployment, account reset, live charge or paid spend. Sandbox, exact refund
eligibility/unknown reconciliation and app/schema rollback remain OPEN.

## OwnerRep review — 2026-11-25
PARTIAL ACCEPTANCE. All16 original PNGs opened and hashes/dimensions verified. Walk-in containment and displayed seeded report slice accepted. Checkout1024 notice below fold,390 notice incomplete; immediate-success capture pending. Split image is alternate seeded representation, not actual per-tender UI output. See `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_FINAL_BOUNDED_AUDIT.md`. No release approval.
