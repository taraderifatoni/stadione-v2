# W01 production-shaped isolated recovery — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-prodshape` — source `c9695e7`; build `T_a_ZkM8TItXmjja1k7hg` |
| Lingkungan | Isolated candidate `127.0.0.1:3210` via host-rewrite `:3211`; proxy `:3209`; PostgREST `:3113`; owned DB `w01_pos_stage_20261124202644_246830` built from versioned migrations incl. reservation invariant. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + full-page. PNG_INDEX lists BOTH PNG dimensions and browser viewport explicitly. |
| Konteks | Real GoTrue login `staff.qa@w01.test`, venue owner; unresolved checkout from deterministic provider failure with no-live adapter. |
| Acuan | `OWNER_REP_W01_RECOVERABLE_PAYMENT_AUDIT.md`, `docs/execution/W01_EVIDENCE.md`. |
| Bukti | `docs/execution/rehearsals/w01-prodshape-evidence.log`, `w01_pos_stage_setup.log` (migration 17), `w01-pos-fixture-assertions.log`, `w01-ps-build3.log`, `PNG_INDEX.json`. |
| Deviasi | Paid/failed/unavailable state screenshots at all four widths were not recaptured after the final build; earlier accepted paid visual and 159/159 route tests cover classification. No prior screenshot relabelled. |
| Pemeriksaan PM | All 7 images opened. Independent recovery panel visible before court selection at every width, reference readable, keyboard focus outline visible, full notice present in full-page. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Not release approval. |

| File | State | Viewport / PNG |
|---|---|---|
| recovery-panel-1440.png / -1024.png / -768.png / -390.png | independent unresolved checkout panel with verify button | 1440x900 / 1024x768 / 768x1024 / 390x844 |
| recovery-panel-390-full.png | same panel, full-page | 390 viewport / 390x844 PNG |
| unknown-panel-1440-full.png | full notice + panel together | 1440x900 / 1440x900 PNG |
| recovery-keyboard-focus-1440.png | keyboard focus on verify button | 1440x900 |

No production migration/deployment/live charge/spend. Sandbox, exact refund eligibility and
app/schema rollback remain OPEN.

## OwnerRep review — 2026-11-25
All7 original PNGs opened, hashes/dimensions7/7; tests159/159 independently rerun. Responsive pending-panel layout/focus ACCEPTED. Functional recovery CHANGES REQUIRED: actual handler booking-only no-op and before-court null dereference reproduced; production resolve write/race safeguards incomplete. Paid/failed/unavailable visual matrix pending. See `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_PRODSHAPE_AUDIT.md`. No release approval.
