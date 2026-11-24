# W01 Rework Evidence — payment route correctness (S3, PM interim)

Alamat audit `docs/execution/OWNER_REP_W01_W03_AUDIT.md` (main). **CHANGES REQUIRED → rework**,
bukan merge/deploy. Semua temuan audit ditutup di branch ini.

## 1. Perbaikan per temuan audit

| # | Audit finding | Perbaikan | Bukti |
|---|---|---|---|
| 1 | literal `\n` + contoh Request-Target | `join("\n")` newline nyata; `DOKU_CALLBACK_TARGET="/api/payment/callback"`; KAT Python independen | `tests/fixtures/doku-notification-kat.json`, test KAT |
| 1b | Checkout FAILED regresi paid→failed | `nextPaymentStatus` mengabaikan FAILED CHECKOUT; `paid/refunded` terminal tidak mundur | test status + SQL assertion #4 |
| 2 | owned bookingId, arbitrary referenceId | `canonicalReference` menolak konflik ID; create route hanya satu referensi typed; semua field dari DB | test create conflict/amount/unauthorized |
| 3 | marker sebelum write; any DB error → 200 | RPC atomik `process_doku_notification`: INSERT … ON CONFLICT attempt, `FOR UPDATE`, validasi, transisi, **baru** `processed`; error → 500/503 | migration + SQL assertion #1–#4 |
| 4 | POS filter tidak bukti 1 invoice = 1 txn | `invoices.invoice_number → pos_transaction_id` eksak; `payment_details || jsonb` (preserve keys) | `posTransactionForInvoice` test + SQL assertion #1 |
| 5 | refund FAILED/PROCESSING tetap refunded | state machine `settled/pending/failed`; PROCESSING → 202 tanpa tulis lokal; idempotency key `REFUND-<txn>` | test refund 3 jalur + SQL unique key |
| 6 | test helper self-sign | tes **route-level** lewat `make*POST` + `PaymentDb` fake, + KAT eksternal + RPC DB nyata | `payment-route.test.ts` |

Source default endpoint juga diperbaiki: `target` default kini route aktual, bukan
`/payments/notifications`. Amount/currency diambil dari payload dan dicocokkan dengan
`payment_records.amount` (tanpa kolom currency: IDR di-assert eksplisit).

## 2. Perintah & hasil (24 Nov 2026)

| Command | Result |
|---|---|
| `node --import ./tests/alias-register.mjs --test tests/juara/*.test.ts` | **97/97 pass** (80 lama + 17 baru) |
| `npx tsc --noEmit` (filter file W01) | 0 error |
| Migration rehearsal DB throwaway `w01_rehearsal` (VPS, bukan produksi) | `MIGRATIONS_OK` |
| RPC assertions (success, duplicate, mismatch, FAILED-ignore, refund key) | `RPC_ASSERTIONS_OK` |
| Rollback rehearsal (drop objek migrasi ini) | `ROLLBACK_COMPATIBLE`, tabel baseline utuh |

Catatan: `CREATE EXTENSION pg_cron` dijalankan dengan baris dihapus pada **copy rehearsal**
karena pg_cron hanya boleh di DB `postgres`; file migrasi asli di repo tidak diubah.
SSH sempat timeout sekali, lalu berhasil; tidak ada operasi terhadap DB produksi.

## 3. Rework audit kedua (`OWNER_REP_W01_REWORK_AUDIT.md`)

Tidak ada accepted piece yang ditulis ulang. Enam temuan baru ditutup:

1. **ACL**: `REVOKE ALL ... FROM PUBLIC, anon, authenticated` ditaruh dalam transaksi yang sama
   dengan `CREATE FUNCTION`; `GRANT` hanya untuk `service_role`. Dibuktikan dengan
   `has_function_privilege` (PUBLIC/anon/authenticated = false, service_role = true) dan
   direct RPC anon → `insufficient_privilege`, service_role → sukses.
2. **State graph**: `refunded` terminal (`refunded→SUCCESS` diabaikan); `EXPIRED` dipetakan ke
   `failed` karena baseline CHECK hanya `pending/paid/failed/refunded` — tidak ada nilai `expired`
   ilegal. Graf eksplisit identik di TS dan SQL.
3. **POS**: `SELECT count(*), min(pos_transaction_id::text)::uuid` mensyaratkan **tepat satu**
   invoice → POS record; settlement dicatat di `payment_details.doku_status` karena baseline CHECK
   hanya `completed/refunded`. Halaman POS kini menulis `doku_invoice_id` dan baris `invoices`
   saat checkout dibuat (sebelumnya invoice acak client-side dan tidak ada linkage).
4. **Event conflict**: request_id yang sama dengan hash/invoice berbeda → `event_conflict`, bukan duplicate.
5. **Refund recovery**: `provider_result` dipersisten; 202 direkonsiliasi ke SUCCESS lewat
   `finalize_doku_refund` atomik; attempt `failed` bisa retry; error klaim DB → 503 (bukan 202);
   eligibility + invoice paid eksak + write lokal atomik; finalisasi gagal → 503 retry, bukan success.
6. **Durable intent**: `payment_intents` ditulis **sebelum** provider call; retry memakai invoice yang
   sama dan tidak membuat checkout kedua; kegagalan persistence lokal mengembalikan 503 + intent
   recoverable, bukan 200 palsu.

Bukti executable: `docs/execution/rehearsals/w01_rehearsal.sh`, `w01_assertions.sql`,
`w01_rollback.sql`, `w01_run.log` (MIGRATIONS_OK, ACL_OK, SUCCESS_DUP_CONFLICT_OK,
STATE_GRAPH_OK, FAULT_ATOMICITY_OK, REFUND_FINALIZE_OK, ROLLBACK_COMPATIBLE),
`w01_build.log`. Fault injection: trigger gagal pada INSERT notifikasi **setelah** write
payment/booking → transaksi TCP rollback; payment/booking/event/notification tetap bersih.

Tes: **101/101** (17 route test baru dari audit pertama + 4 skenario audit kedua).
Full `npm run build` (dengan `.env.local`) **exit 0** — compiled + TypeScript + 54 static pages.

## 4. Batas

- Tidak ada deploy, migrasi produksi, transaksi riil, atau kredensial dicetak.
- RPC dan route baru **belum** dilepas ke produksi; payment risk masih aktif sampai gate.
- Direct RPC anon diblokir di DB rehearsal; lingkungan produksi belum diverifikasi ACL-nya.
- Reviewer wajib membuka bukti ini; PM tidak self-accept.
- Worktree: `/home/taradfs/.local/share/opencode/worktree/bcc306/w01-payment-safety`,
  branch `feat/pod/S3/W01-payment-safety`.

## 5. Audit `OWNER_REP_W01_FOCUSED_AUDIT.md` — partial progress, not closed

Addressed in this worktree (uncommitted until this commit):
- `provider_created` replay now **repairs a missing `payment_records` row before returning 200**;
  `paymentByInvoice` error → 503, never 200. Test: replay repairs missing record.
- Exclusive durable intent claim (`claim_payment_intent` RPC, migration `20260730000014`);
  losing concurrent caller gets 409, or reconciles from the winner's stored URL.
- Refund: stored PROCESSING is **polled** via injected `lookupRefund` and finalized on SUCCESS;
  empty/failed results no longer produce permanent 202; DB error → 503.
- Offline/cash refund uses `finalize_offline_refund` — no DOKU invoice requirement.
- Additive migration widens `pos_transactions.payment_method` to include `doku` (verified against
  deployed baseline CHECK) and adds `settlement_status` with backward-compatible default `settled`;
  callback syncs settlement on verified SUCCESS.
- POS checkout now records `doku_invoice_id` + invoice linkage before receipt; failed checkout
  stops the flow instead of showing a false successful receipt.
- Tests: 104 total (101 + 3 new), full `npm run build` exit 0.

**Still open (no false claim):** real provider sandbox/idempotency proof, exact invoice/tenant
fixtures against deployed schema, late-link recovery test, and mandatory POS UI screenshots at
1440/1024/768/390 with pending/provider-failure/settled/refund states. Not merged or deployed.

## 6. Audit `OWNER_REP_W02_STRICT_W01_RECOVERY_AUDIT.md` — further partial progress

- Migration `20260730000014`: fixed untyped `v_inv` record (now scalar `v_inv_count/v_inv_number`);
  real PostgreSQL rehearsal `w01_rehearsal3` applies migrations 12–14 and
  `MIG14_RPC_OK` proves atomic refund finalize + offline ineligibility guard. Logs persisted in
  `docs/execution/rehearsals/w01_migration14_*.{sql,log}`.
- POS page actually changed now: invoice + `pos_transactions` (settlement_status pending) are
  created **before** the provider call; non-2xx/no-URL checkout sets settlement_status failed and
  returns an error with **no success receipt**; client invoice is passed to create route for the
  durable intent; receipt number uses the real DOKU invoice.
- `createDokuPayment` request-ID wiring, fence tokens for expired leases, exact pre-provider
  invoice/tenant validation, real refund lookup endpoint verification, and provider sandbox proof
  remain **explicit blockers** — no guessed production endpoint or live charge attempted.
- **Mandatory POS screenshots (1440/1024/768/390, pending/failure/settled/refund) are still not
  supplied** because no authorised POS staff session with venue membership exists. Visual review
  pending; no claim of acceptance.
- Tests 104/104, full build exit 0. Not merged/deployed.

## 7. Audit `OWNER_REP_W01_SQL_POS_W02_LEASE_AUDIT.md`

- Browser-supplied `invoiceNumber` is no longer accepted at all: create route derives the invoice
  from the authenticated server-side reference. Test: browser invoice `INV-ATTACK-OTHER-TENANT`
  ignored, canonical `INV-…` persisted. 105/105 tests, full build exit 0.
- POS detail write and failure marking are guarded by `settlement_status=pending`, so a callback
  that already settled/refunded cannot be overwritten by a late provider response or catch path.
- Remaining open (not claimed closed): callback-before-response integration test with real DB,
  durable provider request ID/fencing, exact pre-provider refund invoice validation,
  report/shift exclusion of pending money, fresh independent cash positive/negative SQL fixtures,
  and provider sandbox proof.
- **POS visual evidence still pending.** Isolated QA Auth exists but the isolated stack has no POS
  schema, venue membership, shift or deterministic provider stub wired to the running candidate;
  a fake-cookie substitute is not acceptable. No authentic POS screenshots were produced in this
  checkpoint; visual review remains pending.

## 8. Audit `OWNER_REP_W01_INVOICE_W02_CLEANUP_AUDIT.md`

Durable payment-record correlation is now created **before** the provider call, inside the
authenticated route after the exclusive intent claim. Insert/read errors return 503 and the
provider is never called. Test proves insert failure → no provider call, no false 200.
106/106 tests and full build pass. No browser invoice accepted; POS reads the canonical invoice
from the server response. Remaining open: server transaction that also validates POS/venue/amount
mapping in the same RPC, callback-before-response real-DB sequence, authoritative unknown/refund
reconciliation, report/shift exclusion, and the mandatory POS staging fixture/screenshots.

## 9. Audit `OWNER_REP_W01_PREFLIGHT_W02_RELEASE_AUDIT.md`

`public.prepare_checkout` RPC (migration 15) now authorizes reference/venue/amount/POS and creates
intent + canonical invoice + payment record + invoice→POS mapping **in one server transaction
before the provider call**. POS no longer inserts invoice mapping; it passes validated
`posTransactionId` and reads the server invoice. Real DB `w01_rehearsal4` proof:
`MIG15_OK`, `MIG15_EARLY_CALLBACK_OK` — callback before provider response settles payment and syncs
POS settlement; replay returns the same invoice with no duplicate record; amount mismatch rejected.
106/106 tests, full build exit 0. Provider request-ID/fencing, unknown/refund reconciliation,
report/shift exclusion, sandbox proof and mandatory POS screenshots remain open.

## 10. Audit `OWNER_REP_PREPARED_CHECKOUT_PERSISTENT_LOCK_AUDIT.md`

`prepare_checkout` now requires exact POS identity (reference_type/id, booking_id, payment_method
`doku`, state completed, settlement pending/settled, venue+amount) and rejects replay with a
different POS id or changed intent identity. POS receipt uses canonical server invoice (no random
number); browser mapping insertion remains removed. `claimIntent` requires explicit `ok=true`.
106/106 tests and full build pass. This checkpoint does **not** claim the staging foundation,
QA login or POS screenshots are complete; those remain the next milestone.

## 11. Audit `OWNER_REP_EXACT_POS_STAGING_FOUNDATION_AUDIT.md`

Non-DOKU POS receipt number restored (canonical DOKU invoice retained). Real DB `w01_rehearsal4`
negative fixtures `MIG15_NEGATIVES_OK`: same-venue/same-price wrong booking rejected, different-POS
replay rejected, changed-amount replay rejected, valid replay keeps one invoice mapping and one
payment record. SQL + log persisted under rehearsals/. Remaining release gates unchanged.

## 12. Provider no-live guard (audit `OWNER_REP_W02_CANDIDATE_ROUTING_AUDIT.md`)

`src/lib/doku/client.ts` now throws before any fetch when `PAYMENT_PROVIDER_STUB=1`, so staging
cannot silently call the live provider. This is a call blocker, not a deterministic stub adapter;
provider sandbox/idempotency proof remains a separate release gate.

## 13. Provider guard coverage (audit `OWNER_REP_EXACT_CANDIDATE_LOGIN_AUDIT.md`)

Centralized `src/lib/doku/guard.ts` now gates every outbound provider path: checkout.create,
shared fetchWithRetry (check status/poll), refund.create and refund.status. Under
`PAYMENT_PROVIDER_STUB=1` all entrypoints throw before network. Zero-fetch spy test proves 0 outbound
calls. 108/108 tests, full build exit 0. This is call blocking, not a deterministic stub adapter;
provider sandbox/idempotency remains a separate release gate.

## 14. Staging adapter wiring (audit `OWNER_REP_LOCAL_ADAPTER_RECOVERY_AUDIT.md`)

Server-only selectors now route checkout/refund/refund-status through the deterministic staging
adapter when `PAYMENT_PROVIDER_STUB=1`; live functions remain guarded and are otherwise unchanged.
The W02 loopback proxy serves `/stub/*` so the returned checkout URL no longer 404s. 109/109 tests
with zero-network adapter/guard coverage. This is UI/integration simulation only; provider sandbox,
fencing and report gates stay open.

## 15. Selected refund lifecycle package

Actual selected-handler tests (119/119 total, full suite log persisted) prove:
paid payment + provider PROCESSING stays pending with no finalize/refund insert and no second
provider call; refund SUCCESS finalizes exactly once with zero fetch; failed/unknown provider result
fails closed with no settlement; refund/failure status is independent of payment status override;
distinct invoices produce distinct refund identities. Staging adapter remains UI/integration
simulation only — provider sandbox, request-ID fencing, exact pre-provider refund validation,
report/shift exclusion and real POS proof remain open.

## 16. Pre-provider eligibility / fencing fixtures

121/121 tests (log persisted): malformed or missing claim result fails closed (409, zero provider
calls); prepare_checkout rejection for foreign/mismatched reference is 422 before claim/provider;
MIG15 real-DB negatives already prove exact POS identity and replay guards. Evidence is adapter/
SQL boundary only; durable concurrent replay and provider sandbox remain open.

## 17. Durable request ID + fenced completion

`generateSignature` now accepts a forced Request-Id; `fetchWithRetry` and `createDokuPayment`
propagate the stored `providerRequestId` from `prepare_checkout` onto the wire. Intent completion
is fenced by `.eq("doku_request_id", providerRequestId)` in `updateIntent`; a stale writer gets 503
and cannot mark provider_created. Tests 123/123 with log. Attempted FRESH DB rerun of MIG15
negatives over SSH returned **rc=255 (connect timeout)**; earlier persisted MIG15 receipts remain
the only DB evidence this checkpoint — no new DB claim.

## 18. Atomic claim generation/token fencing

Migration `20260730000016_claim_token_fencing.sql`: `claim_payment_intent` now rotates
`claim_token` and increments `claim_generation` on EVERY acquisition (including post-expiry)
while keeping the durable provider `doku_request_id` stable. New atomic
`complete_checkout_intent(key, token, invoice, url)` accepts only `status=claiming` +
exact token + exact invoice and flips to `provider_created` in one statement; stale/empty token
is rejected. Route uses the returned token, not an equality filter on the stable provider ID.
124/124 tests with persisted log; adapter-level simulation proves A/B same provider ID with
different tokens, B completes, late A rejected and URL unchanged. SQL execution proof on a real
DB remains PENDING: bounded SSH probe returned rc=124 connect timeout this milestone; no mock
error is presented as DB race proof. Provider sandbox/concurrency DB effects are still open.

## 19. Route preflight guards + MIG16 rehearsal package

Three audited defects fixed BEFORE any provider call: prepare must return `ok===true` with a
nonempty string invoice and durable request_id; claim must return `ok===true` with a nonempty token
whose invoice/provider id match the prepared values; completion requires `data.ok===true` (null,
`{}`, `"true"` and `ok:false` all fail closed). Regression matrix 126/126 with zero provider calls
on every preflight failure. Runnable MIG16 SQL rehearsal (lease held, expire/reacquire with new
token and stable provider id, stale-A rejection/URL unchanged, wrong invoice/token/state, ACL,
callback interleaving, duplicate-record check) persisted in rehearsals/. A bounded remote execution
was attempted; if unavailable the SQL proof remains pending rather than claimed.

## 20. MIG16 rehearsal safety rework

Reworked package: unique per-run allowlisted DB name, `W01_STAGE` override refused, exclusive
owner lock + manifest before mutation, refuse pre-existing DB, self-contained auth/users/uid
bootstrap, pinned uploads with SHA receipt into run-owned unique remote paths, verified cleanup
with retained evidence on failure. SQL fixture: removed stray trailing EOF, isolated wrong-token /
wrong-invoice / non-claiming negatives with exact reasons and no mutation, PUBLIC checked via
pg_proc.proacl grantee 0 plus service_role positive/anon+authenticated negative, callback asserts
payment paid + POS settlement + duplicate no-op + single record. Explicitly labelled SERIAL state
fixture; concurrent two-connection race, SET ROLE service execution and rollback rehearsal remain
open. Local stub refusals `MIG16_REFUSAL_TESTS 4/4` prove fixed-stage and held-lock refusal with
zero remote mutation. Remote execution NOT attempted in this milestone; DB proof still pending.

## 21. Ownership state machine fix (DO NOT RUN remote until local gate)

Unsafe cleanup path fixed: DB is dropped ONLY when `DB_OWNED=1` (set after a confirmed successful
CREATE); pre-existing DB, failed existence query and CREATE collision schedule ZERO DROP and retain
the lock. Trap is installed immediately after lock acquisition; manifest/lock are removed LAST only
after verified absence and zero failures. Canonical lowercase run id with no truncation ensures
one-to-one DB/lock mapping; `W01_STAGE` override refused. Host and container dirs are both owned and
cleaned; uploads are pinned and hash-verified on the container. Foundation transform for pg_cron is
recorded explicitly (no cluster config change). SQL PUBLIC ACL assertion corrected to `IF EXISTS`
with `aclexplode(coalesce(proacl,acldefault(...)))` on the exact function, generation/token
persistence asserted; early-callback claim reduced to an honest mapping check (not an executed early
event). Stateful stub tests `MIG16_OWNERSHIP_TESTS 9/9` prove pre-existing/query-fail/CREATE-fail
produce no DROP and no lock removal. Two-connection race, SET ROLE execution and rollback remain
open. No remote execution attempted.

## 22. Exclusive dirs, container transform, strict name, exact ACL

Exclusive `mkdir` (not `mkdir -p`) for host and container dirs; adopted directories are refused and
never removed. Foreign-sentinel stub proves refusal with no `rm -rf` and retained lock. DB name is
lower-case canonical, bounded to <=63 bytes, no truncation. pg_cron transform now runs INSIDE the
container via an owned uploaded script; source and effective SHA are recorded. SQL ACL uses
`to_regprocedure(...)` for the exact overload and `aclexplode(coalesce(proacl,acldefault(...)))`.
`MIG16_OWNERSHIP_TESTS 12/12`. Full remote runner success, two-connection race, SET ROLE and
rollback remain open; no remote execution attempted.

## 23. Runner container path / transform rework (local gate NOT complete)

Container run root is now a single-level `/tmp/<owner>-container` created exclusively; host root is
`/tmp/<owner>-host`. The pg_cron transform is produced locally into the owned host dir, uploaded,
copied into the owned container dir, and its remote SHA is compared with the EXPECTED local SHA
(not merely logged). Ownership tests still pass. A full-run stub harness with simulated
host/container filesystems was started but does not yet reproduce the runner's success path;
therefore the required FULL local gate is NOT passed. No remote execution attempted.

## 24. Corrected MIG16 remaining-proof package (prepared, integrated, not executed)

All six audit findings addressed in one coherent revision: seeded PAY-SETROLE/PAY-RACE2/PAY-RB2
intents via prepare_checkout; explicit `AS claim` aliases with captured variables; serialized
lease takeover commits A's claim, rejects fresh B, expires deterministically, B reacquires and
completes, late A is rejected as stale_token, winner URL/state/generation/token asserted; SET ROLE
switch asserted outside the 42501 denial handler with service_role positive and anon/authenticated
negative on both claim and complete; rollback asserts an in-transaction transition and exact
pre/post state. Integrated into `w01_mig16_assertions.sql`, which the owned runner executes before
cleanup (invocation count unchanged); superseded standalone files labelled. Local receipts rerun:
filesystem model 11/11 (SQL simulated only), ownership 12/12, refusal 4/4. NO PostgreSQL execution;
real SQL, true two-connection race and provider gates remain pending.

## 25. Corrected integrated MIG16 SQL (still prepared, not executed)

ROLLBACK moved out of any EXCEPTION block to a top-level BEGIN / asserted DO / ROLLBACK sequence;
a durable TEMP baseline is captured in autocommit before it and compared afterwards with
`IS DISTINCT FROM` across status, URL, generation, token, record and mapping counts. Both exact
overloads now have ACL checks; SET ROLE switches are asserted outside 42501 handlers with
service_role positive plus anon AND authenticated denial for claim and complete. Winner assertions
are null-safe, invoice-scoped and compare exact URL/status/generation/token; `pg_sleep` removed and
serial label made honest. The broken standalone race script is disabled/archived. Local orchestration
suites still pass: model 11/11 (SQL simulated), ownership 12/12, refusal 4/4. NO PostgreSQL
execution, no remote run; true two-session race, app/schema rollback compatibility, provider
sandbox and authenticated POS/JUARA screenshots remain pending.

## 26. Peer review of direct-help 76610e7

Independently inspected the rollback fix: typed intent row, canonical invoice from the PAY-RB2
baseline (no arbitrary shared-reference LIMIT 1), full JSON baseline for intent plus ordered
payment-record/invoice rows compared with IS DISTINCT FROM, and STRICT lookups. Race script now
exits 2 immediately. Local suites rerun: model 11/11 (SQL SIMULATED ONLY), ownership 12/12,
refusal 4/4. README and archived SQL copies corrected: canonical executable is
`w01_mig16_assertions.sql` only. One bounded connectivity probe follows; no SQL claim until actual
execution.

## 27. ACTUAL MIG16 SQL execution (owned disposable DB) — PASS

After peer review and a successful bounded SSH probe, the source-pinned owned runner executed once
on PostgreSQL 15.8. Identity: source `5e3b2d8e87f0e7a9578142d31ee1a4fbd8ae70f4`,
runner SHA `c17cd1dc…`, SQL SHA `2cc6a0e1…`, PG `PostgreSQL 15.8`. Result: `MIG16_SCHEMA_OK`,
`MIG16_ALL_SERIAL_PROOFS_OK`, `MIG16_ALL_ASSERTIONS_OK`, `MIG16_CLEANUP_OK`, exit 0. Effective
foundation SHA expected=actual (`b53f4cd7…`). Evidence: mig16_runtime_identity.log,
mig16_runtime_run.log, mig16_connectivity_probe.log. This is REAL serial SQL execution including
SET ROLE ACL controls, committed-style lease takeover semantics inside the documented single
transaction, full-JSON transactional rollback comparison and callback assertions. It is NOT a
two-connection concurrency proof, not app/schema rollback compatibility, not provider sandbox and
not authenticated POS/JUARA visual acceptance — those gates remain open.

## 28. True two-session race source (prepared, integrated, LOCAL GATE NOT PASSED)

Added source-pinned `two_session_race.py`: two independently identifiable psql backends, phase 1
committed A claim / fresh-B lease_held / deterministic expiry / B takeover+completion / late-A
stale_token with unchanged winner state and one canonical payment+mapping; phase 2 true contention
with exactly one success and one lease-held evaluated from returned rows. Runner uploads with SHA
pin and invokes it before cleanup. Model extended for race upload/python and a racefail mode, BUT
the local filesystem model currently fails the new fixture-ID orchestration step; therefore the
local safety gate is NOT passed. Accepted serial runtime evidence is preserved; NO new remote
execution of the concurrent phase was performed. True two-session proof remains pending.

## 29. Two-session driver repair — local gate STILL NOT PASSED

Repaired driver contract: target-DB query helper (`sqlDB`) with -X/-v ON_ERROR_STOP, exact
intent→invoice→POS join and cardinality/UUID/amount validation; RPC results parsed as single JSONB
values (no pipe kv or table-column assumptions); bounded selector-based stdout/stderr reads with
deadlines and DB timeouts; owned children registered immediately and reaped with cleanup failures
propagated; phase 2 uses real pg_blocking_pids observation of B blocked by A before commit.
Model updated for pipe-delimited validated fixture IDs, 13 uploads and argument-validated python
stub. HOWEVER the local model still fails the success case at the race-script upload validation
assertion. Gate not passed; no remote concurrent execution. Accepted serial evidence preserved.

## 30. Two-session driver ownership/binding repair (no remote run)

Driver now enforces canonical lowercase run id and exact `w01_mig16_<run-without-dash>` DB binding,
uses byte-based bounded selector transport, starts B's worker before observing `pg_blocking_pids`
and commits A BEFORE awaiting B's result, and terminates/reaps only its own verified backend PIDs
with absence re-check. Local input-validation tests `two_session_driver_inputs 3/3` reject uppercase
run id, unbound DB, malformed UUID and invalid amount/timeout before any child starts. Runner and
filesystem_model.py remained frozen to the direct-help owner. NO remote concurrency execution.

## 31. Driver transport/lifecycle repair — LOCAL GATE NOT PASSED

Peer-reviewed direct-help d1428ed (runner invoice_number/log/UUID fixes, model 12/12 SQL-simulated).
Driver rewritten with canonical lowercase run-id/DB binding, binary unbuffered pipes, explicit
per-stream buffers and newline framing, global deadline, statement/lock/idle-transaction timeouts,
correct phase-2 ordering (A claim in open transaction -> B worker -> pg_blocking_pids observation
-> A COMMIT -> join B), JSON type checks and owned-backend cleanup with accumulated failures.
Input tests 3/3 pass. HOWEVER local transport tests are 3/5 (combined result+marker and partial
line cases fail with the current fake-docker harness); the driver safety gate is NOT passed.
No remote concurrent execution. Accepted serial runtime 7208a46, app/UI/W02 unchanged.

## 32. Two-session driver safety gate — LOCAL PASS (no remote concurrency)

Peer-reviewed test-only handback 1ff3045. Driver: active run-owned manifest validated before any
child; canonical lowercase run-id/DB binding; binary unbuffered per-call deadline bounded by the
global deadline; statement/lock/idle timeouts applied to ALL three sessions; pg_blocking_pids
phase ordering (A BEGIN+claim -> B worker -> observe block -> A COMMIT -> join B); JSON type checks;
backend verification via the still-open control session BEFORE closing sessions, owned PID scope,
and cleanup failure forces nonzero via an outcome holder. Receipts:
`two_session_inputs_receipt.log` 4/4, `two_session_transport_receipt.log` 6/6 (fake child only).
NO remote concurrent execution; accepted serial runtime 7208a46, app/UI/W02 unchanged.

## 33. Driver cleanup-lifecycle correction — HONEST GATE STATUS

Accepted transport 6/6 and input 4/4 preserved. Driver main restructured: scalar result evaluated
AFTER the finally block; cleanup failures force nonzero; proof marker emitted only after verified
cleanup; control session excluded from its own termination targets; worker backends matched by
database + run-tag + backend_start + PID before cancel/terminate; fresh cleanup budget; all sessions
closed with accumulated failures and control absence verified by a fresh identity-scoped session.
A dependency-injected lifecycle harness was started but its fake RPC responses do not yet reproduce
the full success path; therefore the LIFECYCLE gate is NOT claimed as passed. NO remote concurrent
execution. Accepted serial SQL 7208a46 and app/UI/W02 unchanged.

## 34. Driver lifecycle identity/budget repair — GATE STILL HOLD

Accepted scalar return-after-finally and control exclusion preserved. Driver now applies the full
identity predicate (database + PID + application_name + backend_start) to EVERY cancel/terminate,
renews the control session's cleanup budget, cancels/joins the tracked B worker before closing its
pipes on all paths, caps streamed log bytes, and uses an identity-scoped fresh verifier. Input suite
restored to 4/4 with a unique known-absent manifest ID (existing fixed artifact left untouched);
transport 6/6. The dependency-injected lifecycle harness still fails its success path with generic
fake responses; LIFECYCLE GATE REMAINS HOLD. NO remote concurrent execution. Serial 7208a46 and
app/UI/W02 preserved.

## 35. Driver bounded teardown proof (direct-help freeze on lifecycle test)

Direct help owns/froze `tests/juara/two_session_lifecycle.py` + its receipt and is building a
stateful fake (held lock/event B, actual main success/fault paths, exact cleanup predicate checks).
Driver-only changes this turn: total per-call stream byte cap (65536, not per-chunk) in `Session.sql`;
`psql_once` one-shot bounded admin query that exits so no verifier/observer backend is left behind;
`wait_absent` polling guard that absorbs post-terminate absence races for both worker and verifier
backends; verifier's own backend-disappearance proof after `close()`. Injection point for the
stateful fake: module-global `psql_once` (and `Session`) are resolved at call time, so both can be
monkeypatched. Local sanity unchanged: transport 6/6, input 4/4 (unique known-absent manifest).
LIFECYCLE GATE still HOLD pending the direct-help handback. NO remote concurrent execution.
Accepted serial SQL 7208a46 and app/UI/W02 preserved. No production mutation/deploy/live charge.

## 36. Two-session finishing edits + stateful lifecycle peer review

Peer-reviewed direct-help 2cc68b4: replaced invalid hex-id/generic harness with a stateful fake that
runs the ACTUAL main() (per-intent invoice/provider/token/generation, fresh lease refusal,
deterministic expiry, held transaction until COMMIT, event-blocked B, unknown SQL fails closed).
Reran against pinned source: lifecycle 4/4 (success/closefail/observerfail/expiredwork), transport
7/7 (new run-wide output-cap fail-closed test), input 4/4, ownership 12/12, refusal 4/4, filesystem
model 12/12 SQL_SIMULATED_ONLY. Driver finishing edits: FINITE run-wide IO budget (charge_io, fails
closed) replacing the per-chunk truncation claim; phase2 now compares exact claim_generation and
asserts canonical record+mapping (exactly one intent row with winning token/generation, no B dup).
Runner persists driver hash and the bounded race stream log locally before remote dir cleanup.
All simulation only; ONE owned disposable concurrent rehearsal follows as a separate evidence step.

## 37. ACTUAL two-session concurrent runtime — PASS (owned disposable DB)

One source-pinned runner execution at source 22afa76 (driver 5a9b72…, runner 2e3c7fe…,
SQL 2cc6a0e…), PostgreSQL 15.8, UTC 16:12:55Z→16:14:16Z, rc0, elapsed81s. Distinct real backends
control=466664 A=466671 B=466678; `RACE_PHASE2 one_success_one_leaseheld` after observing B blocked
by A via pg_blocking_pids before A COMMIT, with exact generation + canonical record/mapping checks.
Phase1 committed takeover/stale-A verified. Driver `MIG16_TWO_SESSION_PROOF_OK` + `MIG16_CLEANUP_OK`;
runner `MIG16_TWO_SESSION_PHASE_OK` + final `MIG16_CLEANUP_OK` (DROP + count=0). Independent read-only
VPS check: DB_EXISTS=0, OWNED_BACKENDS=0, host/container run dirs absent. Receipt:
mig16_concurrent_runtime_receipt.json; identity/run logs + per-run .sha and .race-stream persisted.
This is REAL concurrent SQL proof on a disposable DB only — NOT production, NOT release approval;
authenticated POS/JUARA screenshots, provider sandbox, app/schema rollback and W02 journeys pending.

## 38. Scope correction (no SQL rerun)

Per OWNER_REP_CONCURRENT_RUNTIME_AUDIT.md: phase2 `canonical`/`total` both count
public.payment_intents (one winning intent, no B duplicate); they do NOT count
payment_records/invoices. Phase1 separately proves the payment/invoice 1|1 correlation. Receipt
clarified; raw history preserved; accepted concurrency not rerun for wording.
