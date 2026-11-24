# W01 pinned old-app rollback compatibility — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-rollback-runbook-evidence` — pinned app `1a2655c` (historic build `qvS-txjemv-TSPma4ib3y`, isolated rebuild `w9MWk4aCN4M--D8ybjz6p`); candidate `9bbc8c2` / build `07hTLGr62lJix4sRYsm1n` |
| Lingkungan | One owned disposable DB `w01_pos_stage_20261124224153_290659` through MIG20; old app isolated at :3212 via owned host proxy :3213, candidate :3210 via :3211, proxy :3209, PostgREST :3113. Proxy env was set but NOT an enforced egress boundary; server-side egress unproven. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + 390 full-page where needed. PNG_INDEX has SHA256/dimensions (9/9). |
| Konteks | Real `staff.qa@w01.test` session on the same upgraded schema. Candidate created a paid checkout and one settled refund before the old app ran. |
| Bukti | `docs/execution/rehearsals/rollback-compat/evidence.log`, `snapshot-before.log`, `snapshot-after-old-checkout.log`, `snapshot-after-old-refund.log`, `snapshot-after-candidate-return.log`, `old-refund-replay.json`, `candidate-refund.json`. |
| Pemeriksaan PM | All 9 images opened. Old report reads candidate state but uses legacy accounting; old checkout modal shows `Rp NaN` with no durable tender; old refund claims local success with null refund id; candidate return shows correct accounting and no new duplicates. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Gate result is PARTIAL/FAILED for checkout and refund compatibility, not release approval. |

| File | State | Viewport |
|---|---|---|
| old-report-1440/1024/768/390.png | old app reads upgraded-schema state, legacy accounting | four widths |
| old-checkout-blocked-1440.png / -390.png / -390-full.png | old checkout 500, invoice modal `Rp NaN`, no durable tender | 1440, 390, 390 full |
| old-refund-unsafe-success-1440.png | old refund 200 with null id and duplicate refunds rows | 1440 |
| candidate-continuity-1440.png | candidate returns, correct labels/accounting, no new duplicates | 1440 |

No production migration/deploy/live charge/spend. Provider sandbox/idempotency remains OPEN.

## Independent OwnerRep review — 2026-11-25

All nine actual images opened; hashes/dimensions verified. Accepted as FAILED rollback/compatibility evidence, not visual or release approval of the old app. NaN invoice and unsafe local refund observed; candidate report rendering does not prove damaged rows were repaired. Egress-denial and safe read-only containment remain unproven. Audit: `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_ROLLBACK_RUNBOOK_AUDIT.md`.
