# W01 owned migration register (candidate schema pin)

Scope: the disposable fixture orchestrator `scripts/juara/w01_pos_stage_setup.sh`. These are the
pinned, additive migrations applied to EVERY owned W01 fixture used for rollback/provider rehearsal.
Hashes are the local SHA256 recorded in `docs/execution/rehearsals/w01_pos_stage_setup.log` for the
2026-11-24T224153Z_290659 run. No destructive down-migration is part of this pin; SQL `ROLLBACK`
in a test transaction is not an application rollback proof.

| Order | Migration | SHA256 (pinned source) |
|---|---|---|
| 01 | 20260730000001_foundation.sql | (see setup log; pg_cron line stripped for disposable fixture) |
| 02 | 20260730000002_booking.sql | (see setup log) |
| 03 | 20260730000003_booking_advanced.sql | (see setup log) |
| 04 | 20260730000004_platform.sql | 3ab483dc833936eb644c9624d855841874586d5fe78c4a6f96bbb3d75c94110e |
| 05 | 20260730000005_pos.sql | 9c3b5d0be2b5bf0ef6020dfb44ffeb2e5ab44aa1ff005f79499fcd6a3e8bc6d0 |
| 06 | 20260730000006_membership.sql | 6ce4532c01aec0a64d6fa4361b647135b426d840bd265fb4d7acceb11b4cc676 |
| 12 | 20260730000012_payment_webhook_events.sql | 1e20939f4bcf2be940f0c6ceaebd0d91825fcf9b04610dda7b94f2c4a8b56fb8 |
| 13 | 20260730000013_payment_refund_finalize.sql | 476afb42fcd61b30f6f4523478b393a6bfafe2ea33f2543f228b3a65d3201aab |
| 14 | 20260730000014_payment_settlement_and_claim.sql | f1536cac1d80d14a3c04b36d653f8ce1868053fa4682e4cff1d7e1cf5df8505b |
| 15 | 20260730000015_prepare_checkout.sql | 1da89e8ff3daa325e48ef70b88d1ba16843d41dd6315ff3494411fcdff76f521 |
| 16 | 20260730000016_claim_token_fencing.sql | 31345d56b4faf1eb243514547182cc7527bc5d33d6a8940048fa3d0c8cfe23b2 |
| 17 | 20260730000017_booking_reservation_invariant.sql | 1fa416ac0c688494bdacc25055c584959962c53eaff5015f9645194100b48a63 |
| 18 | 20260730000018_checkout_terminal_resolve.sql | f5d4fef5e3c7c9db55470e71ecee157db2e968794cdeb545790174118c920cdf |
| 19 | 20260730000019_split_reservation_confirm.sql | d8dba648193c0d098c29e610e4191411dc16fe85c0857bdb039f75080a9bd9fc |
| 20 | 20260730000020_refund_authoritative_preflight.sql | 7e75c5df9f7859d9513f6a66ea305e079dfdd75c47994f51bb8f61b0e92a5d9d |

MIG07-11 are intentionally omitted from the disposable rehearsal schema (academy/seed/cron/counters),
as recorded in the orchestrator's pinned FILES list.

**Prohibited as an operational procedure:** `scripts/juara/w01_rollback.sql` drops MIG12/13 objects
(`doku_refund_attempts`, related functions). It is a historical destructive rehearsal artifact, NOT a
rollback runbook. Never execute it on production or use it as compatibility evidence. Application
compatibility is proven only by switching builds against the same upgraded schema on owned fixtures.
