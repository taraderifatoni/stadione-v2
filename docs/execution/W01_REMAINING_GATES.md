# W01 remaining gates matrix

Statuses are scoped to the owned disposable evidence in this worktree. A local no-live adapter
proof is NOT an actual provider proof. No production migration, deploy, live charge or paid spend.

| Gate | Status | Evidence / prerequisite | Owner decision needed |
|---|---|---|---|
| Refund eligibility + authoritative unknown-outcome reconciliation | IN PROGRESS | Owned route + SQL + real QA screenshot package; preflight zero-provider/zero-write, durable unknown attempt, single finalize, no false settlement | Reviewer visual + technical acceptance |
| Provider sandbox / idempotency external proof | OPEN — concrete prerequisite: sandbox credentials + allowed test Merchant/Secret + idempotency-key contract for refund/status, no live charge | Local adapter scenarios can only prove our control flow, not provider behaviour | Owner/CTO to supply sandbox access and authorize test scope |
| Pinned old-app / new-schema rollback compatibility | OPEN — next after refund package | Disposable DB with exact schema pin + old app pin; no downgrade of production | Owner to approve pins and rollback window |
| Operational manual manager confirmation runbook | OPEN | Written procedure for venue manager confirmation of blocked split reservations; authoritative checks required before any payment-data change | Owner/CTO to own and publish |
| Release acceptance (W01 overall) | OPEN | All gates above accepted; previous scoped acceptances preserved | Owner final sign-off |

Accepted and frozen (do not reopen): MIG16 serial + two-session race proofs, W02 role-aware equity
UI, W03 palette, POS refund fallback fix, mixed gross/refund/net accounting, split multi-row
atomicity, unknown-notice visuals, immediate refund-success copy, scoped throw tests, responsive
pending panel, terminal paid/failed consistency, MIG19 confirmation ACL, truthful split escalation,
shared snapshot invariant receipt (declared fixture scope only).
