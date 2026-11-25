# W01 remaining gates matrix

Statuses are scoped to owned disposable evidence in this worktree. Local no-live adapter proof is
NOT actual provider proof. No production migration, deploy, live charge or paid spend.

| Gate | Status | Evidence / concrete prerequisite | Owner decision needed |
|---|---|---|---|
| Refund eligibility + authoritative unknown-outcome reconciliation | SCOPED ACCEPTED (refund-ack correction); not full refund/provider acceptance | OwnerRep W01_REFUND_ACKNOWLEDGEMENT_AUDIT.md: 189/189, repro closed, 6 changed PNGs VISUALLY ACCEPTED; `w01-refund-gate` evidence remains scoped | No repeat; provider sandbox still separate |
| Provider sandbox / idempotency external proof | OPEN — concrete prerequisite: sandbox Merchant/Secret with refund-create + refund-status endpoints and documented idempotency key semantics; Owner/CTO authorization; no live charge | Local adapter proves control flow only, never provider behaviour | Supply sandbox credentials and authorize test scope |
| Pinned old-app / new-schema rollback compatibility | TESTED — PARTIAL / GATE FAILED for checkout + refund | Exact pin `1a2655c` (historic build `qvS-txjemv-TSPma4ib3y`) on one owned DB through MIG20 with mandatory exact-run bindings; read/report compatible, checkout unsupported (`Rp NaN`, orphan booking), refund replay unsafe (null id + duplicate refunds). Blocking two payment routes alone is not read-only; direct REST/RPC writes and misleading totals remain. The historical guard is NOT a broad isolation boundary (next row). Forward-fix: keep W01 candidate for all mutations; static fallback is availability-only | Reviewer acceptance of FAILED result + containment; do not roll back payment paths |
| Old-app containment (historical experiment) | TESTED PATHS ONLY — broad isolation claim WITHDRAWN | Reviewer accepted denied checkout/unchanged 8-table receipts and ledger 41 allow/14 deny; but actual guard allowed unlisted loopback :35709 (HTTP200 UNALLOWLISTED_LOCAL_CANARY) because 30000-65535 were treated as IPC. Not an OS/network boundary; old payment rollback retired. | No broad approval; do not expand shim; forward-fix/static fallback only |
| Static maintenance fallback | RUNTIME FINDINGS FIXED + D6 SOURCE REVIEW CONSUMED — reviewer pending | Reviewer accepted 5/5 visuals and runbook; raw `//[` crash, `/api/../` normalization, CSP `|| true` and activation-vs-local ambiguity corrected in server/assertions/policy: assertions PASS, PID 316763 healthy after malformed probes, 3 allow/13 deny ledger, exact hashes recorded; HTML unchanged so PNGs preserved. Availability tradeoff only D6 confirmed all four source findings fixed; R-01..R-04 closed by final committed rerun, R-05 W02 pin 5cb87f5 unresolvable recorded as caveat; reviewer technical acceptance still required before activation |
| Pinned integrated journey | BOUNDED CLOSURE DELIVERED — reviewer pending | Committed source 638b05f rebuilt with pin.json (tree/runner/BUILD_ID/artifact digest); owned QAAuth/REST JUARA owner save-reload-conflict-restore, SD exclusion, other-tenant RLS negative, POS pending/callback/refund/report smoke; 16 PNGs opened by PM; owned cleanup pending receipt Explicit public grants/no auth read, UI conflict-restore-save-reload, unknown/reload/verify, canonical manifest+generator verified before/after runtime (digest a411b5e...); 19 new PNGs opened. Reviewer acceptance; provider/incident/production/release still OPEN |
| Operational manual manager confirmation runbook | REPLACED IN PLACE — operational approval pending | D1 consolidated 185-line single procedure integrated by rewriting PM runbook (sha 835ea828…): no universal never-resubmit, verified FAILED sole retry exception, split BLOCKED-ESCALATE_TO_ENGINEERING with no receipt, PM interim technical DRI only | Named human venue incident owner to be assigned by Owner/CTO before operational approval |
| W04 role-safe playbook persistence/output | CLOSURE DELIVERED — reviewer pending | SD save uses saved encrypted finance server-side; 219/219 tests; saved IDs/list/reopen decryption; Owner/SD PDFs rendered and text-extracted with identity/role/time; no immutable versioning claim; renewed pin c64e380c | Reviewer acceptance; provider/human owner/production/release OPEN |
| Release acceptance (W01 overall) | OPEN | D1 JUARA criteria register consumed (39 criteria, 0 production-verified, 86 baseline preserved); all prior scoped acceptances preserved; W02 pin caveat unresolved | Owner final sign-off + verifiable W02 artifact pin |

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
