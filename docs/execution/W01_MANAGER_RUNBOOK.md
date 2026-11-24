# W01 Manager operational runbook — manual verification and escalation

Scope: POS checkout unknown outcome, blocked split-reservation confirmation, and uncertain refund.
This is a MANUAL operational procedure. No step claims automatic recovery or provider-side facts.
Never edit payment tables directly; all state changes must go through the application's
authoritative routes/RPCs with a named, authorized actor.

## Roles and authority

| Action | Allowed actor | Required authority |
|---|---|---|
| Verify payment status | venue `owner` or `manager` | active POS session at that venue |
| Confirm a blocked split reservation | venue `owner` or `manager` | `w01_confirm_split_reservation` RPC (owner/manager only, `pending` state check) |
| Re-check an existing refund attempt | venue `owner` or `manager` | `POST /api/payment/refund` with the SAME tender id (reconciles; never resubmits) |
| Approve manual confirmation | venue `owner` or delegated `manager` | recorded in the audit trail below |
| Modify payment/booking state by raw SQL | NOBODY in normal operations | forbidden; only an emergency change with separate Owner/CTO authorization and change record |

## 1. Unknown checkout outcome (DOKU)

1. Capture from the cashier screen: invoice/reference, request id if shown, time (UTC+7), amount, venue.
2. Tell the cashier **not to pay again** and keep the POS open.
3. Use the POS **Verifikasi Status Pembayaran** control once. It calls `POST /api/payment/status`
   with the authoritative invoice/booking id. The server writes the terminal result through
   `w01_resolve_checkout`; if the write fails the API reports 503 and the status is NOT terminal.
4. If the panel remains unresolved, escalate to the venue manager with the captured reference.
5. Never declare "paid", "failed", "not charged" or "refunded" from a timeout alone.

## 2. Blocked split reservation (cash/split tender saved, booking still pending)

1. The UI message is truthful: tender saved, reservation not confirmed, manager verification required.
2. Manager confirms the booking and tender in the authoritative app view (POS/report) — amount,
   venue, slot and tender rows must agree. Do not infer from a screenshot or cashier note.
3. Only the venue owner/manager may complete confirmation through the application's
   `w01_confirm_split_reservation` RPC. The function locks the booking, requires `pending`, checks
   venue role, uses a conditional update and raises on unexpected row count.
4. While unresolved, payment stays blocked and **no receipt may be issued**. If the RPC returns an
   authorization or state failure, record the code and escalate; do not bypass it with SQL.
5. After confirmation the receipt appears only on an exact `ok=true` response.

## 3. Refund pending / unknown

1. Identify the tender id, original invoice, refund attempt key (`REFUND-<tender id>`), provider
   refund id when present, amount, and the response code observed by the cashier.
2. A `202 pending` or `502 REFUND_PROVIDER_UNKNOWN` means **not confirmed in this app**. It does not
   prove whether funds moved externally. Do not submit a second refund with a new identity.
3. Retrying `POST /api/payment/refund` with the SAME tender id reconciles the durable attempt:
   it polls the provider once and finalizes at most once. A `200 duplicate` is the normal replay.
4. If the response is `409 REFUND_PROVIDER_MISMATCH` or `503 Finalisasi belum terkonfirmasi`, stop;
   preserve the response body and escalate. Do not re-run repeatedly and do not mark the tender
   refunded manually.
5. Only a `200` with `success:true` from the authoritative route is a confirmed refund.

## 4. Mandatory audit trail

One entry per incident, append-only, stored with the daily POS evidence (no secrets or tokens):

```
time_utc7 | venue | actor + role | booking_id / tender_id | invoice / attempt key
observed_http_code + code | authoritative state read (table/route + timestamp)
action_taken | approver | follow_up_owner | resolution_time
```

Never paste provider secrets, JWTs, full bank numbers or raw signatures into the trail.

## 5. Prohibited actions

- Direct `UPDATE`/`DELETE` on `payment_records`, `pos_transactions`, `invoices`, `bookings`,
  `doku_refund_attempts` or `refunds` as a routine fix.
- Treating `payment_details` JSON edits as authoritative settlement.
- Recharging, issuing a second refund identity, or issuing a receipt while state is unknown.
- Claiming provider idempotency or sandbox behaviour from local no-live adapter evidence.
- Using production credentials for experiments; all rehearsal must use owned disposable fixtures.

## 6. Escalation

Unresolved after the checks above, or any mismatch/authorization failure: stop POS action, attach
the audit entry and escalate to the venue owner then CTO/Owner. Provider-side verification requires
the external sandbox/contract gate, which remains open.

## 7. Integrated D1 case matrix (source: `W01_MANAGER_RECOVERY_RUNBOOK_DRAFT.md`)

D1 (`ses_juara_div1_domain`, `opencode-go/hy4-flash-free`) delivered the detailed draft at
`/home/taradfs/stadione-v2/docs/execution/W01_MANAGER_RECOVERY_RUNBOOK_DRAFT.md` (HEAD read `40c45d2`).
Its operational decisions are adopted here; the draft remains the authoritative long-form source.

| Case | Authorized action | Prohibited |
|---|---|---|
| R1 settled replay with valid refund id | Report duplicate; stop | New refund, new invoice, manual status |
| R2 stored SUCCESS not finalized | Reuse SAME request; server reconciles and finalizes once; success only with valid `finalizeAcknowledgement` | Treat stored SUCCESS as final, manual finalize SQL |
| R3 unknown / lost response / null id / malformed lookup | Keep pending/unknown; do not resubmit; escalate with tender, `REFUND-<tender>`, ledger counts | Payment "Verifikasi Status" for refund, new refund, funds claim |
| R4 explicit provider FAILED, verified | Route marks attempt failed; retry ONLY with recorded owner/manager authorization, preflight still eligible, SAME `REFUND-<tender>` key, one effective submit, success only with valid `finalizeAcknowledgement` | New attempt/invoice, treating unknown/malformed as FAILED, manual status edit |
| R5 ineligible preflight | Stop; fix data through approved business flow; escalate if data disputed | Force refund, SQL update, use another account |
| R6 split tender saved, booking pending | **BLOCKED — ESCALATE_TO_ENGINEERING** unless a real manager UI action exists. RPC only flips `bookings.status` and returns `{ok,reason,booking_id}`; it does NOT print a receipt. Verify booking `confirmed` (exactly one row) after any authorized action | Cashier confirms, repeat confirmation, re-pay, manual booking UPDATE |
| R7 split denial / ambiguous transport | Do not re-pay; escalate to manager with booking reference; manual decision recorded | Manual confirmed state, ignore `not_pending`, promise automatic follow-up |
| R8 online checkout UNCONFIRMED | Use **Verifikasi Status** with invoice/booking/request id; clear only on terminal status | Assume it resolves cash-split, re-pay |

**Critical distinction retained:** a settled cash-split tender with a still-pending booking must be
ESCALATED to authorized engineering/manager — never to the payment verification control. No
supported manager resume UI has been demonstrated; RPC existence is not an operational action.
No scheduler exists for automatic recheck; do not promise one.

## 8. Escalation and evidence additions from D1

- `not_authorized` → manager/owner venue with sanitized AUTH code and booking reference.
- `REFUND_PROVIDER_UNKNOWN` / malformed lookup / null id → manager venue then PM, carrying tender id,
  attempt key, ledger submit/lookup counts and BUILD_ID.
- `REJECT` / correlation mismatch → PM then CTO, carrying exact reason and IDs, never credentials.
- Audit trail must include HTTP code + exact reason code, attempt status before/after, ledger counts,
  and who authorized manual confirmation with the decision basis.
- Staging stub facts are not provider facts: outbound DOKU is blocked by `assertProviderNetworkAllowed`,
  `stagingStatus.amount=0`, null-id lookup returns `null`; sandbox/idempotency contract remains OPEN.

## 9. Integration note

The D1 open item "exact owner/DB binding at fixture entrypoint" is resolved in this worktree:
`scripts/juara/w01_owned_manifest.sh` now REFUSES SQL when either `W01_EXPECTED_OWNER` or
`W01_EXPECTED_DB` is missing or mismatched; the rollback package used both on every execution.
D1 corrected its exclusive draft (203 lines) with §4A state-dependent retry: never-resubmit applies
only to `settled`, `pending`+SUCCESS, `PROCESSING/PENDING` and all `unknown` paths; explicit verified
`FAILED` (`reason=provider_failed`) is the sole retry exception under recorded authorization and the
same idempotency key. §4B marks split confirmation `BLOCKED — ESCALATE_TO_ENGINEERING` because no
manager UI/resume action exists and the RPC does not issue a receipt. Other open items (provider
contract, named incident owner, release acceptance) remain OPEN.
