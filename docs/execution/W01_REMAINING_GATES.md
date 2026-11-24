# W01 remaining gates matrix

Statuses are scoped to owned disposable evidence in this worktree. Local no-live adapter proof is
NOT actual provider proof. No production migration, deploy, live charge or paid spend.

| Gate | Status | Evidence / concrete prerequisite | Owner decision needed |
|---|---|---|---|
| Refund eligibility + authoritative unknown-outcome reconciliation | DELIVERED — PM evidence, visual review pending | `w01-refund-gate` package: MIG20 preflight + owned SQL PASS, 181/181 tests, 14 PM-opened PNGs, stub ledger duplicate/concurrent proof, no false settlement | Reviewer technical + visual acceptance |
| Provider sandbox / idempotency external proof | OPEN — concrete prerequisite: sandbox Merchant/Secret with refund-create + refund-status endpoints and documented idempotency key semantics; Owner/CTO authorization; no live charge | Local adapter proves control flow only, never provider behaviour | Supply sandbox credentials and authorize test scope |
| Pinned old-app / new-schema rollback compatibility | OPEN — NEXT task | Disposable DB, exact old app commit pin + new schema pin, disposable data only; never downgrade production | Approve pins and rollback window |
| Operational manual manager confirmation runbook | OPEN | Written procedure for venue-manager confirmation of blocked split reservations, with authoritative checks before any payment-data change | Owner/CTO to own and publish |
| Release acceptance (W01 overall) | OPEN | All gates above accepted; all prior scoped acceptances preserved | Owner final sign-off |

Accepted and frozen (do not reopen): MIG16 serial + two-session race proofs, W02 role-aware equity
UI, W03 palette, POS refund fallback fix, mixed gross/refund/net accounting, split multi-row
atomicity, unknown-notice visuals, immediate refund-success copy, scoped throw tests, responsive
pending panel, terminal paid/failed consistency, MIG19 confirmation ACL, truthful split escalation,
shared snapshot invariant receipt (declared fixture scope only).
