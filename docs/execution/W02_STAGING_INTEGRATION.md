# W02 staging REST repair + candidate routing (partial integration)

- REST 404 PGRST205 repaired IN PLACE (no blind rebuild): re-granted public USAGE/SELECT to
  anon/authenticated/service_role/w02_rest and `NOTIFY pgrst,'reload schema'` on the owned staging
  PostgREST. `GET /venues?select=id&limit=1` through loopback tunnel = **200**.
- Payment migrations 12–15 applied to `w02_app_stage`: `PAYMENT_MIGRATIONS_OK`, 3 RPCs present.
- Other-tenant seed added: `OTHER_TENANT_SEED_OK` (other.qa user, Other Venue/club, owner/member).
- Candidate routing config `scripts/juara/isolated_proxy.js` (Auth→127.0.0.1:13999 tunnel to
  isolated GoTrue, REST→13103 tunnel to isolated PostgREST) + `.env.candidate` with test-only keys,
  `PAYMENT_PROVIDER_STUB=1`, no production fallback. Full `npm run build` with this env = exit 0.
- SSH tunnels live; direct `POST /token?grant_type=password` through proxy for owner.qa = **200**.

## Concrete attempted blocker at this step

Browser login at candidate `/juara/login` with owner.qa credentials did NOT establish a Supabase
session: URL stayed on login, `localStorage` empty, no visible error text, after 3s and reload.
The same credentials succeed via direct GoTrue REST through the proxy (200). Next step is to align
the test anon JWT claims used by `supabase-js` with isolated GoTrue/PostgREST and re-run the login;
no fake-cookie substitution is being used. Provider stub and screenshot package are therefore not
produced in this checkpoint.

## Corrected candidate routing + first authenticated evidence

Root cause was proxy path prefix, not JWT claims. `isolated_proxy.js` now maps `/auth/v1/*` to
standalone GoTrue paths, keeps `/rest/v1/*` stripping, refuses unknown paths and sets timeouts.
Exact W02 candidate launched on owned loopback 3201 (PID 90360, cwd = W02 worktree,
BUILD_ID `3mPmiFbpRTc7e8lSHuXBd`, 7 client-bundle references to `127.0.0.1:3199`), not the
pre-existing W03 server on 3109. Real browser login with owner.qa succeeded: URL `/juara/login`
→ `/juara`, cookie **name** `sb-127-auth-token` (value never read), email visible in shell.
`PAYMENT_PROVIDER_STUB=1` now has a code consumer in `src/lib/doku/client.ts`: live provider calls
throw before fetch.

First screenshot `docs/juara/screenshots/w02-staging-login/01-owner-juara-1440.png` opened by PM:
real authenticated shell/palette, but club context shows **"Data belum bisa dimuat. Muat ulang
halaman."** and "Belum ada klub" although DB has 3 memberships. Tenant-context resolution needs
investigation before acceptance; no visual acceptance claimed. Proxy identity receipt persisted.

## Tenant root cause: QA JWT role empty (audit `OWNER_REP_EXACT_CANDIDATE_LOGIN_AUDIT.md`)

Diagnosis confirmed: isolated GoTrue issued tokens with `role=""` and empty `aud`; authenticated
PostgREST then failed SQLSTATE 22023 `role "" does not exist`, which surfaced as app `clubs/me` 500
and the misleading "Belum ada klub"/0/Aktif dashboard.

Repairs applied to the **isolated** fixture only (production untouched):
- GoTrue admin API set each QA user `role=authenticated` and reset its test password; fresh tokens
  now decode `role=authenticated`, `sub` matching the QA user (values not persisted/printed).
- Staging `auth.uid()` now reads both legacy `request.jwt.claim.sub` and PostgREST v14
  `request.jwt.claims->>'sub'`.
- A `GOTRUE_JWT_AUD=authenticated` trial broke QA password login (400 invalid_credentials) and was
  **reverted**; aud remains empty but PostgREST accepts the tokens.
- Authenticated REST verified: `juara_club_members` 200, `juara_clubs` 200 with a fresh Owner token.
- Fresh browser login on exact candidate 3201: URL `/juara`, the previous "Data belum bisa dimuat"
  error is gone after `auth.uid()` fix, but club context still shows "Belum ada klub".

Next: resolve why the membership lookup still returns no club for the authenticated sub (RLS
policy/column/claim diagnosis) and only then capture final visual states. No RLS bypass or
service_role in browser. Provider guard scope (checkout only) remains a separate open item.

## Audit `OWNER_REP_QA_ROLE_PROVIDER_GUARD_AUDIT.md`

- Screenshot 02 label corrected: the red "Data belum bisa dimuat" banner is STILL present; it is
  failure evidence, not proof that the error disappeared. New manifest pins phase/build/role/state.
- Dashboard now separates loading/error/confirmed-empty: stale error is cleared on retry, playbooks
  HTTP status is checked, and failed queries show "tidak tersedia / belum diverifikasi" instead of
  "Belum ada klub", 0 playbooks or "RLS Aktif".
- Accepted W03 cobalt shell tokens copied into W02 candidate; new build `P0wCmoB6FhB2QHiHuCTPD`,
  PID 96604, cwd W02, port 3202, 7 bundle refs to isolated proxy. New login-page captures opened by PM.
- CONCRETE BLOCKER: SSH to 31.97.49.146 timed out again (`Connection timed out during banner
  exchange`, exit 255) on the attempted verification command; loopback tunnels are gone. No new
  live tenant proof in this checkpoint. No blind Auth/password/AUD resets, no RLS bypass.

## Audit `OWNER_REP_TRUTHFUL_COBALT_CONNECTIVITY_AUDIT.md` — local milestone

- Whole-page truthful states completed: `loadDashboard` extracted to a pure injectable helper;
  loading / ready-empty / ready-data / unavailable are explicit for BOTH club and playbooks,
  including the lower "Playbook terbaru" section and CTA. Failed query no longer renders as
  "Belum ada playbook" or 0. Security card uses neutral policy wording instead of unproven "Aktif".
  `DASHBOARD_STATE_TESTS 6/6` (club fail, playbook fail, both fail, delayed, ready empty, retry recovery).
- Deterministic staging provider adapter added in W01 (`staging-adapter.ts`): pending/success/failure
  checkout+status and refund pending/success/failed scenarios, zero network; shared deny guard intact.
  W01 suite 109/109. Adapter is UI/integration simulation only, not provider sandbox proof.
- Executable recovery packet: `scripts/juara/verify_tenant.sh` + `tenant_assert.py` (bounded SSH
  probe, owned tunnel restore, session/sub/role booleans, membership + club ROW CONTENT counts,
  cross-tenant owner read control). Output is sanitized: no tokens/passwords.
- Connectivity was NOT re-probed in this milestone (per audit instruction to probe only after new
  milestone); the previously reproduced SSH timeout remains the current blocker.

## Audit `OWNER_REP_LOCAL_ADAPTER_RECOVERY_AUDIT.md` — local milestone

- Recovery packet fixed: `verify_tenant.sh` now executes `python3 scripts/juara/tenant_assert.py URL`
  (not `python3 - URL` from empty stdin) and checks exit status + PASS marker. `tenant_assert.py`
  rejects unexpected statuses (500/404/network are failures, never "denied"), derives the other
  club id from the OTHER user's verified positive rows, asserts role/sub/user-id booleans, expected
  club, membership role, club-id agreement and no leaked foreign rows. Local in-process stub tests:
  `TENANT_ASSERT_TESTS 4/4` (valid, backend500, extra foreign rows, wrong role).
- Tunnel note: packet verifies owned listener/session and refuses unknown occupants; no foreign
  process is killed/reused. No live probe in this milestone.
- Dashboard: load() resets club/playbook/error to loading/cleared at retry start; malformed 200
  payloads are treated unavailable; security card uses neutral static copy.
  `DASHBOARD_STATE_TESTS 7/7`. Historical PNG pixels keep their original capture build; newer
  builds are listed separately in the manifest (no relabelling).

## Audit `OWNER_REP_STRICT_RECOVERY_ADAPTER_AUDIT.md` — local milestone

- `tenant_assert.py` now parses URL authority (scheme/hostname/port, no userinfo/path/query/fragment)
  so `http://127.0.0.1:3199@example.invalid` is refused. Memberships queried by current-user
  `user_id`, roles and club IDs checked; cross-target 500/404 now fail. Stub tests 6/6.
- `verify_tenant.sh` refuses unknown port occupants, uses BatchMode/ExitOnForwardFailure and
  127.0.0.1 binds, tracks own tunnel PIDs and cleans only those.
- Staging simulator now has server-only selector with production guard, per-invoice refund/checkout
  identity and `stagingStatus` consumed by the refund lookup. W01 111/111.
- Dashboard security copy neutral ("Berbasis klub"), login helper wording plain, rendered state
  fixture captured at 1440 for loading/error/empty/data with labelled manifest; PM opened all 4.

## Audit `OWNER_REP_URL_TUNNEL_RENDER_AUDIT.md` — local slice

- Tunnel cleanup trap registered BEFORE first mutation; owned PID manifest; unknown occupants refused.
- Tenant check uses real seeded club UUIDs (QA Club `06f814…`, Other `d2b8…`), removes tautology,
  rejects redirects and non-loopback final URLs, validates port; TENANT_ASSERT_TESTS 6/6.
- Stub refund lifecycle separate from payment status: refund_success maps status SUCCESS so
  pending→success reconciliation closes; refund_failed maps FAILED. W01 113/113.
- Review harness now flag-gated (no fake auth cookie): same build 404 flag-off / 200 flag-on.
  Fixture semantics corrected (empty has no invented role/data state shows 2 rows + Liga 2;
  error spacing). 4 final 1440 images opened by PM; manifest pins build/route/time.

## Audit `OWNER_REP_GATED_FIXTURE_REFUND_AUDIT.md` — coherent local slice

- Real dashboard presentation extracted to shared `JuaraDashboardView`; production page and gated
  fixture both render it. Fixture injects labelled data only — no duplicate mock UI.
- Same build `HKgKEmzDgWW_y0ks6MgDu` proves flag off=404 / on=200. 20 fresh frames across
  loading/error/empty/data × 1440/1024/768/390/375 with manifest (route, port, build, time).
  12 representative frames opened by PM; reviewer still needs all 20 for acceptance.
- W01 refund status fully separated from payment status (`stagingRefundStatus`); selected-route
  tests prove pending→pending no settlement, success→finalize exactly once, zero fetch.

## PM independent frontend handoff review + bounded connectivity probe

Independently reviewed W02 commits f3bca6c/bfc4fe2/48b5af9: shared `JuaraDashboardView` preserved,
retry/stale-suppression/payload validation/responsive table changes read; 92/92 tests rerun by PM;
review sheets 1440/375 and table-keyboard-375 opened (real component, no parallel mock UI).
Manifest pins source bfc4fe2, build eKTToPan_VZNQUhyxX-wz, same-build gate 200/404, /juara 307.
This is local fixture review, not authenticated acceptance.

One bounded probe after this milestone (BatchMode/ConnectTimeout8): `timeout 20 ssh ...` returned
**rc=124 with no output** — SSH connection still not established. Tunnel-dependent real
Owner/SD/Other journey could not start; no Auth/RLS/password change attempted.

## Audit `OWNER_REP_FRONTEND_REVIEW_PROBE_AUDIT.md` — independent tunnel lifecycle tests

Extracted owned tunnel management to `scripts/juara/lib/tunnels.sh`, sourced by verify_tenant.sh:
trap registered before first mutation, strict `ss` status, foreign-port refusal, owned PID manifest,
verified kill/wait/force. Executable stub test `TUNNEL_LIFECYCLE_TESTS 12/12` covers
first-created/second-failure cleanup with foreign listener untouched, ss failure (zero ssh calls),
success two-PID acquisition and cleanup, and no-VPS operation. Receipt persisted.

## Audit `OWNER_REP_REFUND_TUNNEL_LOCAL_AUDIT.md` — wrapper fix

`tunnels.sh` EXIT handler now captures original status, disables recursion, runs cleanup, checks
wait/reap, and exits nonzero if EITHER original task or cleanup failed; manifest is retained on
cleanup failure. `verify_tenant.sh` emits TENANT_CHECK_OK separately, and WRAPPER_OK/FAIL comes only
from the EXIT handler. Real-process regressions `WRAPPER_EXIT_TESTS 6/6`: both success=0,
task-ok+cleanup-fail=nonzero, task-fail+cleanup-ok preserves rc7. Stub ssh uses `exec sleep` to
avoid orphan descendants; existing `TUNNEL_LIFECYCLE_TESTS 12/12` still passes.

## Audit `OWNER_REP_WRAPPER_FENCING_FIXTURES_AUDIT.md` — owned cleanup safety

Removed broad `pkill -f 'sleep 20'` from wrapper tests. All fixture processes are tracked via
per-run manifests and reaped by an early test EXIT trap; an unrelated `sleep 30` sentinel is
verified to survive and every case-owned PID is verified dead. tunnel_lifecycle stub now uses
`exec sleep` (no orphan descendants) plus its own temp-dir cleanup. Receipts: WRAPPER_EXIT_TESTS
8/8, TUNNEL_LIFECYCLE_TESTS 12/12. Accepted exit handler unchanged.

## Audit `OWNER_REP_REQUEST_ID_FENCE_CLEANUP_AUDIT.md` — fixture ownership closure

Composed fixture cleanup with library cleanup (no trap overwrite); per-line manifest PID parsing
handles multiple tunnels; case PIDs are registered immediately (before any later assertion) and
included in OWNED_PIDS with bounded wait/reap; unrelated sentinel survives. Interrupted-run proof
terminates the wrapper mid-flight and verifies the owned child is reaped and sentinel survives.
WRAPPER_EXIT_TESTS 10/10, TUNNEL_LIFECYCLE_TESTS 12/12. Production wrapper/UI unchanged.
