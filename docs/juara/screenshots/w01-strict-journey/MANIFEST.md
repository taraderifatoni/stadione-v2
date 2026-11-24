# W01 strict correctness package — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-strict-journey` — source `48e5e81d78aa0dd164e7a757ea4830fefe215890`; build `RWxNB68encV5OhPAhWoDH` |
| Lingkungan | Isolated candidate `127.0.0.1:3210` via host-rewrite `:3211`; proxy `:3209`; PostgREST `:3113`; owned DB `w01_pos_stage_20261124193437_234041`. No-live deterministic adapter. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440x900/1024x768/390x844 plus full-page. SHA256/dims/mtime in `PNG_INDEX.json`. |
| Konteks | Real GoTrue login `staff.qa@w01.test`, venue owner, OPEN shift. Synthetic QA checkout/split/refund state only. |
| Acuan | `OWNER_REP_W01_FINAL_BOUNDED_AUDIT.md`, `docs/execution/W01_EVIDENCE.md`. POS maroon palette is native POS UI. |
| Bukti | `docs/execution/rehearsals/w01-strict-evidence.log`, `w01-pos-fixture-assertions.log`, `w01-strict-build.log`, `PNG_INDEX.json`. |
| Deviasi | Refund provider-throw end-to-end UI capture not obtained in this package; route translation proven by 2 injected-throw tests and DB invariants of adjacent flows. No misleading screenshot relabelled. |
| Pemeriksaan PM | All 7 images opened. Full unknown notice visible at 1024/390; immediate refund success copy at 1440/390; split insert failure shows no receipt. No clipping observed. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Functional claims scoped to logs/tests, not independent replay. Not release approval. |

| File | State | Viewport |
|---|---|---|
| checkout-unknown-full-1024.png / -390.png | full-page unknown-outcome notice | 1024x768 / 390x844 |
| checkout-unknown-notice-1024.png / -390.png | end-of-scroll notice / no-double-checkout block | 1024x768 / 390x844 |
| refund-immediate-success-1440.png / -390.png | "Refund dikonfirmasi server dan selesai." | 1440x900 / 390x844 |
| split-insert-failure-1440.png | atomic split failure, no receipt | 1440x900 |

No production mutation/deploy/live charge/spend. Sandbox, exact refund eligibility and
app/schema rollback remain OPEN.
