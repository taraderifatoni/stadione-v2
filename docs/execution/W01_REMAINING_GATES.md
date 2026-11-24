# W01 remaining gates matrix

Statuses are scoped to owned disposable evidence in this worktree. Local no-live adapter proof is
NOT actual provider proof. No production migration, deploy, live charge or paid spend.

| Gate | Status | Evidence / concrete prerequisite | Owner decision needed |
|---|---|---|---|
| Refund eligibility + authoritative unknown-outcome reconciliation | SCOPED ACCEPTED (refund-ack correction); not full refund/provider acceptance | OwnerRep W01_REFUND_ACKNOWLEDGEMENT_AUDIT.md: 189/189, repro closed, 6 changed PNGs VISUALLY ACCEPTED; `w01-refund-gate` evidence remains scoped | No repeat; provider sandbox still separate |
| Provider sandbox / idempotency external proof | OPEN — concrete prerequisite: sandbox Merchant/Secret with refund-create + refund-status endpoints and documented idempotency key semantics; Owner/CTO authorization; no live charge | Local adapter proves control flow only, never provider behaviour | Supply sandbox credentials and authorize test scope |
| Pinned old-app / new-schema rollback compatibility | TESTED — PARTIAL / GATE FAILED for checkout + refund | Exact pin `1a2655c` (historic build `qvS-txjemv-TSPma4ib3y`) on one owned DB through MIG20 with mandatory exact-run bindings; read/report compatible, checkout unsupported (`Rp NaN`, orphan booking), refund replay unsafe (null id + duplicate refunds). Blocking two payment routes alone is not read-only; direct REST/RPC writes and misleading totals remain. An enforced owned-fixture boundary is proven in the next row, but that is NOT safe rollback approval. Forward-fix: keep W01 candidate for all mutations | Reviewer acceptance of FAILED result + containment; do not roll back payment paths |
| Safe maintenance containment on owned fixture | PROVEN BOUNDARY — NOT rollback approval | Enforced Node egress guard + GET-only maintenance proxy + canary PASS (allowed read 200; denied socket/fetch/DNS/direct PostgREST and all REST writes/RPC/payment routes); row-content hashes identical before/after; old checkout denied at 1440/1024/768/390 + 390 full. Legacy TOTAL still not NET; forward-fix preferred | Reviewer boundary acceptance; still no production rollback approval |
| Operational manual manager confirmation runbook | CORRECTED DRAFT INTEGRATED — operational approval pending | D1 draft + PM integration exist; OwnerRep W01_ROLLBACK_RUNBOOK_AUDIT.md:31-35 needs retry semantics corrected (never-resubmit only for pending/unknown/settled; FAILED retry is controlled and authorized) and real manager/engineering action path (RPC existence is not a UI) | D1 corrects exclusive draft; PM integrates; named incident ownership before operational approval |
| Release acceptance (W01 overall) | OPEN | All gates above accepted; all prior scoped acceptances preserved | Owner final sign-off |

Accepted and frozen (do not reopen): MIG16 serial + two-session race proofs, W02 role-aware equity
UI, W03 palette, POS refund fallback fix, mixed gross/refund/net accounting, split multi-row
atomicity, unknown-notice visuals, immediate refund-success copy, scoped throw tests, responsive
pending panel, terminal paid/failed consistency, MIG19 confirmation ACL, truthful split escalation,
shared snapshot invariant receipt (declared fixture scope only).

D6 desk review consumed 2026-11-24T22:58:16Z: independent source-pin reconciliation (54c2889 ==
9bbc8c2 == 40c45d2 on src), same PARTIAL/FAILED gate conclusion, no safer old artifact locally.
Old binary provenance is commit+log based (build dir removed by verified cleanup; Next BUILD_ID not
reproducible). Pinned MIG12-20 SHA256 register added in this worktree; destructive w01_rollback.sql
explicitly prohibited as an operating procedure. Provider sandbox remains the external dependency.
