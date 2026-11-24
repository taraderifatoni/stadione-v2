# W01 POS correctness rework — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-pos-rework` — source `dd137cb46db2f0d755416aec96b8f2dbda387c37` (+ fixture grant `eb21c88`); build `SKy4KYA2dVgkD19kr0E8w` |
| Lingkungan | Local isolated candidate `127.0.0.1:3210` via host-rewrite `:3211` (`Host: pos.stadione.pro`), proxy `:3209`, PostgREST `:3113`, owned DB `w01_pos_stage_20261124183018_217989` with MIG16 ACLs intact. Deterministic no-live adapter. NOT production. |
| Capture | 25 Nov 2026, Asia/Jakarta (UTC+7); agent-browser 0.33.1; zoom 100%; viewport + one full-page (390x984). SHA256/dimensions/mtime per file in `PNG_INDEX.json`; exact historical wall-clock times not invented. |
| Konteks | Real GoTrue login `staff.qa@w01.test` (venue owner, OPEN shift). Synthetic DOKU (150.000 x2) + cash (50.000) fixtures; one DOKU refunded. No real customer/payment data, no tokens/passwords in artifacts. |
| Acuan | `OWNER_REP_W01_POS_JOURNEY_AUDIT.md`, `docs/execution/W01_EVIDENCE.md`. POS maroon/dark palette is native POS UI, not the JUARA premium direction. |
| Bukti | `docs/execution/rehearsals/w01-pos-rework-evidence.log`, `w01_pos_stage_setup.log`, `w01-rework-build-staging.log`, `PNG_INDEX.json`. |
| Deviasi | Report shows "Settled (gross)" twice (breakdown row + explicit row) — redundant but not misleading. Checkout-failure message has a double period. Both cosmetic; no settlement truth issue. |
| Pemeriksaan PM | All 16 images opened. Refund pending/success/failure/network/invalid-JSON messages are distinct and correctly colored; report shows gross 350.000, refund 150.000, NET 200.000 with SETTLED/REFUND labels; after second refund NET 50.000; mobile full-page contains lower content; no horizontal clipping. |
| Review | VISUAL REVIEW PENDING — reviewer must open actual images. Functional claims are scoped to sanitized logs/source/tests, not independent replay. Not release approval. |

## Images
| File | State | Viewport |
|---|---|---|
| checkout-failure-1440.png | structured provider failure, no receipt | 1440x900 |
| refund-pending-1440.png / -390.png | HTTP202 pending, no local write | 1440x900 / 390x844 |
| refund-success-1440.png / -390.png | 200 reconciled, server refunded | 1440x900 / 390x844 |
| refund-failure-1440.png / -1024.png / -768.png / -390.png | 502 failure, no local write | four widths |
| refund-network-failure-1440.png | aborted fetch -> network message | 1440x900 |
| refund-invalid-json-1440.png | malformed body -> invalid response message | 1440x900 |
| report-mixed-1440.png / -1024.png / -768.png / -390.png / -390-full.png | mixed-method truthful totals (gross/refund/net) | four widths + 390x984 full |

## Notes
- The fixture script now includes the minimal service_role DML grant required by the refund state machine; this was discovered by a real fail-closed 500 and is not a broad grant.
- No provider sandbox, app/schema rollback or payment eligibility gate is claimed closed by this package.

## OwnerRep independent review — 2026-11-25
PARTIAL ACCEPTANCE: all16 original images opened; hashes/dimensions16/16 verified; full tests142/142 independently rerun. Browser refund fallback finding closed; demonstrated notice/mixed-report slices accepted. POS release remains CHANGES REQUIRED for Walk-in DOKU false settlement, unknown checkout wording, fixture grant/path/evidence limitations. See `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_POS_REWORK_AUDIT.md`. No production approval.
