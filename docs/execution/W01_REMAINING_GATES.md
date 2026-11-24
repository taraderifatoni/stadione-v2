# W01 remaining gates matrix

Statuses are scoped to owned disposable evidence in this worktree. Local no-live adapter proof is
NOT actual provider proof. No production migration, deploy, live charge or paid spend.

| Gate | Status | Evidence / concrete prerequisite | Owner decision needed |
|---|---|---|---|
| Refund eligibility + authoritative unknown-outcome reconciliation | CORRECTIONS DELIVERED — PM evidence, visual review pending | `w01-refund-gate` + `w01-refund-ack` packages: MIG20 read-only preflight (no row locks), replay-before-eligibility, explicit finalize acknowledgement, strict correlation, 189/189 tests, OwnerRep repro closed, 20 PM-opened PNGs across both packages | Reviewer technical + visual acceptance |
| Provider sandbox / idempotency external proof | OPEN — concrete prerequisite: sandbox Merchant/Secret with refund-create + refund-status endpoints and documented idempotency key semantics; Owner/CTO authorization; no live charge | Local adapter proves control flow only, never provider behaviour | Supply sandbox credentials and authorize test scope |
| Pinned old-app / new-schema rollback compatibility | TESTED — PARTIAL / GATE FAILED for checkout + refund | Exact pin `1a2655c` (historic build `qvS-txjemv-TSPma4ib3y`) on one owned DB through MIG20 with mandatory exact-run bindings; read/report compatible, checkout unsupported (`Rp NaN`, orphan booking), refund replay unsafe (null id + duplicate refunds). Containment: read-only rollback only, block old payment routes, keep W01 candidate for mutations | Reviewer acceptance of FAILED result + containment; do not roll back payment paths |
| Operational manual manager confirmation runbook | DELIVERED — PM draft | `docs/execution/W01_MANAGER_RUNBOOK.md`: roles, unknown checkout, blocked split confirmation, refund pending/unknown, mandatory audit trail, no blind status SQL | Owner/CTO to adopt and publish operationally |
| Release acceptance (W01 overall) | OPEN | All gates above accepted; all prior scoped acceptances preserved | Owner final sign-off |

Accepted and frozen (do not reopen): MIG16 serial + two-session race proofs, W02 role-aware equity
UI, W03 palette, POS refund fallback fix, mixed gross/refund/net accounting, split multi-row
atomicity, unknown-notice visuals, immediate refund-success copy, scoped throw tests, responsive
pending panel, terminal paid/failed consistency, MIG19 confirmation ACL, truthful split escalation,
shared snapshot invariant receipt (declared fixture scope only).
