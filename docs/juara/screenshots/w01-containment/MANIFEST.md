# W01 maintenance containment — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-contained-maintenance-evidence` — pinned old app `1a2655c`, guarded rebuild `BtiVSZOLZboasfU1sxRXW`; candidate `9bbc8c2` / `07hTLGr62lJix4sRYsm1n` |
| Lingkungan | Owned disposable DB `w01_pos_stage_20261124230413_301873` through MIG20, exact owner/DB bindings; old app :3212 via :3213 with enforced Node egress guard, maintenance read-only proxy :3214, tunnels :13999/:13113. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + 390 full-page. PNG_INDEX has SHA256/dimensions (5/5). |
| Konteks | Real `staff.qa@w01.test` session. Checkout attempt is a DENIED containment control, not a legacy payment probe that reached provider. |
| Bukti | `docs/execution/rehearsals/containment-proof/evidence.log`, `canary.log`, `maintenance-ledger.jsonl`, `rows-before.log`, `rows-after.log`. |
| Pemeriksaan PM | All 5 images opened. UI shows no receipt, no false settlement; checkout fails at the boundary with raw `TypeError: Failed to fetch` (old-artifact diagnostic, not a payment outcome). No clipping of actionable text. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. This is containment evidence, NOT read-only rollback approval or financial-report correctness. |

| File | State | Viewport |
|---|---|---|
| maintenance-checkout-denied-1440/1024/768/390.png | old checkout blocked by read-only boundary, no write | four widths |
| maintenance-checkout-denied-390-full.png | same blocked state with bottom controls visible | 390 full page |

No production migration/deploy/live charge/spend. Provider sandbox/idempotency and release approval remain OPEN.

## Independent OwnerRep review — 2026-11-25

All five images opened, hashes/dimensions verified. Accepted as specific denied-checkout evidence, NOT production maintenance UX or broad network-isolation acceptance. 1024 viewport does not show bottom error; other frames show raw failure/no receipt. Actual guard permits arbitrary high loopback ports: reviewer-owned unallowlisted port35709 returned200. Runbook original sections remain contradictory to appendix. Audit: `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_CONTAINED_MAINTENANCE_AUDIT.md`. Old payment rollback remains FAILED.
