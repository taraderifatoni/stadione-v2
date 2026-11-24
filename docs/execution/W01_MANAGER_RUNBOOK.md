# W01 Manager Recovery Runbook — integrated operator procedure

Status: integrated from D1's consolidated single procedure (`W01_MANAGER_RECOVERY_RUNBOOK_DRAFT.md`,
185 lines). This REPLACES the earlier role table, identification, authoritative-state and case
sections; no conflicting appendix remains. Not release approval. PM is **interim technical
escalation DRI**; a named human venue owner/incident owner is still UNASSIGNED by Owner/CTO.

## 0. Non-negotiable principles

1. No-resubmit applies to `pending`, `unknown`, and `settled`: 202/`PROCESSING`, lost response,
   timeout, null provider ID, failed/malformed lookup, and settled replay do NOT authorize a new
   submission.
2. Sole exception: explicitly verified provider `FAILED` may be retried under §4.1 with recorded
   authorization and the same identity/key.
3. Transport failure is NOT `FAILED`: the route returns `REFUND_PROVIDER_UNKNOWN` (502); the
   `threw/null -> failed` mapping in `classifyRefundResult` is bookkeeping only.
4. Never change status by raw SQL; transitions only through authorized application routes/RPCs.
5. Do not claim provider funds moved or did not move. The app can only state local confirmation.
6. Staging stub is not provider truth; raw RPC/permission text is never shown to users.
7. The split-confirmation RPC is NOT a receipt. It changes `bookings.status` and returns
   `{ok, reason, booking_id}` only; no supported manager resume UI has been demonstrated.
8. Without a real manager UI, a blocked split stays `BLOCKED — ESCALATE_TO_ENGINEERING`.

## 1. Roles and real authority

| Actor / role | May actually do | May NOT do |
|---|---|---|
| Cashier / venue staff | Read status, copy references, relay sanitized messages, escalate | Change status, call RPC, submit refund, confirm reservation, mutate data |
| Venue `owner` / `manager` (role, not a named human) | Submit refund; give recorded authorization for a verified FAILED retry; decide reservation outcome only through a supported UI | Confirm via RPC outside UI, invent UI, use another account |
| PM — interim technical escalation DRI (role) | Receive blocked/unknown escalations, name authorized engineering, coordinate evidence/containment, integrate the runbook | Act as venue manager, promise automatic follow-up, execute production without separate mandate |
| Engineering named by PM | Handle BLOCKED cases on owned/isolated resources | Use production access or old build without a separate mandate |
| service_role (trusted server) | Run preflight/finalize RPCs server-side | Be used by staff/UI or recorded in logs |

`not_authorized` escalates to venue owner/manager, then to PM as technical DRI if no supported path
exists. Record role + reference + time; do not invent a human name.

## 2. Identification before any action

Collect and match: tender `pos_transactions.id`/`transactionId`, `booking_id`, `reference_type` +
`reference_id`, `venue_id` from `shifts.venue_id`, venue/shift, `amount`, payment method, DOKU invoice
and `payment_id`, refund key `REFUND-<tender>`, `provider_refund_id`, attempt status and
`provider_result`, runtime BUILD_ID/commit, route, role, environment and time (UTC+7).

Preflight correlation must pass: tender `completed` + `settled` + amount > 0; exactly one paid
`payment_records` with same venue/reference/amount; no paid record of the same reference at another
venue; for online, non-empty invoice, exactly one `invoices` mapping and `invoice.total_amount =
tender.amount`; no other live attempt key on the tender. Cash/split skips invoice but keeps
venue/amount/state/role checks.

## 3. Authoritative read order (read-only)

1. Attempt first by `idempotency_key`: `settled` + valid ID = duplicate; offline settled without ID
   needs explicit finalize acknowledgement (failure = 503, not success); `pending` = reconcile the
   SAME attempt, do not resubmit; `failed` = distinguish verified FAILED (§4.1) from transport
   failure/unknown.
2. `w01_refund_preflight(txn, user, invoice, key)`: service_role, read-only, NOT a row lock; two
   reads do not prove immunity to concurrent mutation.
3. Booking status: read current `pending`/`confirmed`/`cancelled`/other. The RPC is not an operator
   instruction and prints no receipt (MIG19:4-22).
4. Online checkout: `POST /api/payment/status`; terminal only `paid`/`failed`/`refunded`;
   `unknown`/pending remains unconfirmed.
5. Refund provider verdict `settle | pending | failed | unknown | reject` from the SAME attempt;
   `unknown`/`reject` is never success.
6. Staging ledger: compare `refund_submit` vs `refund_lookup` per invoice.

There is NO universal "polls once" rule. Every request reads the same attempt; lookup counts are
recorded, not assumed fixed for all states.

## 4. Single operator procedure

| Case | Read state | Allowed action | Forbidden / final status |
|---|---|---|---|
| R1 | `settled` + refund ID | Report duplicate/existing refund_id; stop | Resubmit, new invoice, SQL status |
| R2 | `pending` + stored SUCCESS, correlation valid | Reconcile same attempt; finalize once; success only with `ok=true` acknowledgement | Treat stored SUCCESS as final, SQL finalize, new submit |
| R3 | `pending` + PROCESSING/PENDING/no result | Poll SAME attempt; 202 is not terminal; `unknown` -> 502 | Resubmit, claim done |
| R4 | Lost response / timeout / null ID / lookup unavailable / malformed / `unknown` | Keep PENDING/UNKNOWN; escalate manager venue -> PM DRI; verify when provider contract exists | Payment "Verifikasi Status" for refund, resubmit, funds claim |
| R5 | Explicit verified FAILED | Retry ONLY under §4.1 conditions | Treat unknown/malformed as FAILED, new attempt/invoice, SQL status |
| R6 | Ineligible: `source_not_paid`, `foreign_venue`, invoice/amount mismatch, `not_authorized`, correlation mismatch | Stop; fix via approved business flow; escalate if data disputed | Force refund, SQL update, borrow account |
| R7 | Split tender saved + booking `pending`, real UI action available | Authorized owner/manager confirms through the AVAILABLE UI, then re-verify booking `confirmed`, exactly one row | Assume RPC prints receipt, repeat confirm, re-pay, SQL status |
| R8 | Split denial / ambiguous transport / NO manager resume UI | `BLOCKED — ESCALATE_TO_ENGINEERING`; sanitized message + booking reference; manager venue -> PM DRI -> authorized engineering | Direct RPC confirm, ignore `not_pending`, promise automatic follow-up, invent receipt |
| R9 | Online checkout `doku_status='UNCONFIRMED'` | Use checkout **Verifikasi Status** with invoice/booking/request id; clear only on terminal | Assume it resolves cash split, re-pay |

For a settled cash-split tender with a still-pending booking, the payment verification control is
NOT relevant: this is manual/blocked escalation, not automatic recovery.

### 4.1 Verified FAILED retry — the only exception

1. Verdict must be `failed` with `reason='provider_failed'` from a validated provider FAILED status,
   not transport/lookup/malformed failure.
2. Venue owner/manager gives recorded authorization: role, time, reason, tender/booking reference;
   PM DRI records receipt of the escalation without replacing the venue role.
3. Preflight passes again; no other pending/settled attempt on the tender; venue/reference/amount/
   invoice identical.
4. Retry uses the SAME `REFUND-<tender>` key (`retryRefundAttempt`: failed -> pending), not a new
   attempt/invoice; at most one effective submit verified in the ledger.
5. Success only after a valid `finalizeAcknowledgement`; `data.ok !== true`, error or malformed
   identity yields 503, not success.

### 4.2 Split access boundary

`w01_confirm_split_reservation` checks `auth.uid()` + venue owner/manager + `pending` + `ROW_COUNT=1`
and returns JSON only; the wrapper `confirmSplitReservation` merely forwards it. The only user-facing
text is "hubungi pengelola venue (manager) untuk konfirmasi manual" — an escalation instruction, not
a button/screen. Without a demonstrated UI/resume path the state is `BLOCKED — ESCALATE_TO_ENGINEERING`.

## 5. Escalation (PM = interim technical DRI)

| Trigger | To | Evidence carried |
|---|---|---|
| `not_authorized` / cashier unsure | venue owner/manager role | booking ref, venue, time, sanitized AUTH code, cashier role |
| Refund unknown / malformed / null ID | manager venue -> PM DRI -> engineering | tender ID, attempt key, provider ID, `REFUND_PROVIDER_UNKNOWN`, submit/lookup counts, BUILD_ID |
| Verified FAILED retry | owner/manager authorization -> PM DRI | verdict/reason, key, preflight trace, one-submit plan |
| Correlation reject / mismatch | PM DRI -> CTO | preflight reason, ids, read evidence, no credentials |
| Split blocked / no manager UI | manager venue -> PM DRI -> authorized engineering | booking status, tender, role, BLOCKED reason, written decision |
| Provider sandbox/idempotency | Owner via PM/CTO | missing contract fields/questions |

No automatic escalation or automatic recheck is implemented; do not promise one. Every incident
records a functional actor/role and interim DRI; a named human venue owner is still to be assigned.

## 6. Mandatory audit trail

Record without secrets: UTC+7 time, route, BUILD_ID/commit, environment, actor ROLE; tender/booking/
reference/venue/invoice/amount/method; idempotency key, attempt status before/after, provider ID,
lookup verdict; exact reason code + HTTP status; ledger submit/lookup counts; FAILED retry
authorization (role/time/reason/reference); split decision basis and verified booking status; visual
evidence with metadata opened by PM before review. All numbers come from read state.

## 7. Limits

- Staging stub is deterministic no-network simulation; `stagingStatus.amount=0` is not business data.
- Provider live path/contract unverified; missing correlation fields are not claimed as checked.
- Preflight is read-only, not a row-lock/concurrency proof.
- No manager resume UI; RPC prints no receipt; manual/blocked handling only.
- Old payment rollback is FAILED and RETIRED. Broad isolation claim withdrawn: the historical guard
  allowed unlisted loopback :35709; only tested denial paths remain as evidence. Static maintenance
  fallback is availability-only, PREPARED until reviewed, not data/report compatibility.
- Acceptance is scoped, never release approval.

## 8. Open decisions

Provider sandbox/idempotency contract; whether to build a real manager resume UI; named venue-human
incident owner (PM interim only); policy for `not_pending` bookings with saved tender; verifiable
static fallback activation boundary; automatic recheck if ever desired; final release acceptance.

## 9. Source references

`src/app/api/payment/refund/route.ts`, `src/lib/payment/refund-guard.ts`, `src/lib/payment/decisions.ts`,
`src/lib/payment/adapter.ts`, MIG19/MIG20, `src/lib/pos/{reservations,escalation-copy,recovery-controller}.ts`,
`src/lib/doku/*`, and audits `OWNER_REP_W01_REFUND_ACKNOWLEDGEMENT_AUDIT.md`,
`OWNER_REP_W01_ROLLBACK_RUNBOOK_AUDIT.md`, `OWNER_REP_W01_CONTAINED_MAINTENANCE_AUDIT.md`.
D1 source draft: `/home/taradfs/stadione-v2/docs/execution/W01_MANAGER_RECOVERY_RUNBOOK_DRAFT.md`.
