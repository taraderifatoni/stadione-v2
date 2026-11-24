# W01/W02/W03 integrated candidate — source / build / evidence matrix

Prepared locally in an ISOLATED integration worktree from merge-base `3a2a87828ec2`. No production
deploy, DNS/network change, live provider call, credential access or paid spend. Old payment rollback
remains FAILED/RETIRED; static fallback is ACCEPTED as PREPARED only, not activated.

## 1. Exact source pins and acceptance evidence

| Stream | Source pin | Artifact / build identity | Reviewer evidence actually accepted |
|---|---|---|---|
| W01 payment/app | `04c74ae` static acceptance; HEAD now `d5e351d` (docs-only correction of malformed-target wording). Payment app source pin `9bbc8c2`, candidate BUILD_ID `07hTLGr62lJix4sRYsm1n` (src identical to `54c2889`). | W01 candidate build from prior packages; combined build below is NEW. | MIG16 serial/two-session, MIG19 confirmation, split escalation, terminal paid/failed, refund replay/ack/correlation, truthful pending copy, static runtime corrections `OWNER_REP_W01_STATIC_RUNTIME_ACCEPTANCE.md`. All SCOPED. |
| W02 release hygiene | HEAD `2231d2c059c4b142d92eb450faf938c0697852af`; role-aware slice accepted at that line. Board pin `5cb87f5` is UNRESOLVABLE locally and is NOT a release artifact. D6 lists verifiable commits (`2231d2c`, `e36508b`, `e9929ac`, `e9bbb0d`, `1931b9e`, `f5f3a88`, `bfc4fe2`, `f3bca6c`, `1ae08f1`, `dacd29b`, `3bcfe1a`) and historical BUILD_IDs (`1PwUqmDDxE-EpmGO0oPw4`, `3mPmiFbpRTc7e8lSHuXBd`, `eKTToPan_VZNQUhyxX-wz`, `pyfUDwLU8dfxR96r6CKvC`). | Release identity must be `ARTIFACT_SHA256` from BUILD_ID + `.next/server/app` + `.next/static` + `source_sha` + `runner_sha256` (`W02/docs/execution/RELEASE_RUNBOOK.md:23`). Owner/CTO must confirm the triple pin; existence of `2231d2c` is not release proof. | W02 role-aware equity UI VISUALLY ACCEPTED; CAS/tunnel/cleanup evidence scoped. Historical runner/authenticated findings resolved by newer audits and not reopened. |
| W03 premium D3 | HEAD `7cc1922`; bounded palette follow-ups accepted. | Existing W03 screenshot indexes / build IDs retained as scoped evidence; not re-run here. | W03 follow-up visual acceptance; no blanket JUARA palette approval. |
| Integrated candidate | Worktree base `3a2a878`, patches from the three branch heads applied with `git apply --3way`, one conflict resolved in `src/lib/doku/client.ts` (W01 shared `assertProviderNetworkAllowed` guard supersedes W02's inline stub check and covers all provider entrypoints). Final isolated integration commit SHA is recorded in the PM board/evidence receipt (not self-referenced here). | NEW isolated BUILD_ID `hVCFzbkmX3dUCJ-8Ibv0A`; combined suite 207/207 tests (alias loader). | This document is PREPARED evidence, not release acceptance. |

Patch hashes (owned rehearsal artifacts): W01 `d416534dba0fcf…`, W02 `22db2584f94917…`, W03
`9bf08400bc7de0…`; resolved `src/lib/doku/client.ts` sha256 `f718c73f334d5e…`.

## 2. Scoped integration diff

- W01 contributes payment routes, guards, refund lifecycle, MIG12–MIG20, POS recovery, owned SQL
  scripts/tests, static maintenance artifacts, and docs.
- W02 contributes release-hygiene scripts/tests and dashboard/wizard CSS fixes.
- W03 contributes JUARA premium D3 UI/CSS and preview components.
- Overlap resolution: W01∩W02 `src/lib/doku/client.ts` resolved to the stricter W01 guard (both
  branches block stubbed live calls; W01 covers every provider entrypoint). W02∩W03 `juara.css` and
  `WorkspaceShell.tsx` applied cleanly; integration CSS retains W02 fixes plus W03 premium rules.
  W01∩W03: none. Main checkout has unrelated uncommitted docs/CSS; those are EXCLUDED from integration.
- Binary screenshot docs were excluded from patches (`docs/juara/screenshots/**`, `*.png`) because
  build/test evidence does not depend on them and previously accepted PNG hashes remain authoritative.

## 3. Build/test evidence (isolated only)

```
worktree = /home/taradfs/.local/share/opencode/worktree/bcc306/w01-integration
base = 3a2a878; patches W01/W02/W03 applied; conflict resolved as above
PATH = /home/taradfs/.nvm/versions/node/v24.16.0/bin:...
env = loopback-only staging values, PAYMENT_PROVIDER_STUB=1, dummy DOKU/JWT keys; no real credentials
build = bash scripts/juara/w01_pos_candidate.sh 3210 pending build -> rc0, BUILD_ID hVCFzbkmX3dUCJ-8Ibv0A
tests = node --import ./tests/alias-register.mjs --test tests/juara/*.test.ts -> 207 tests, 207 pass, 0 fail
```

No server, tunnel, database, provider endpoint or browser was started in this integration rehearsal.
No production artifact was touched.

## 4. Included / excluded / blocked

Included: accepted scoped source slices from all three branches, their tests and migrations; combined
build/test proof above. Excluded by design: docs-only main dirt, binary screenshots, production
deployment config, any external provider integration, destructive rollback scripts, and the historical
invalid W02 pin `5cb87f5`. Blocked/OPEN: provider sandbox/idempotency contract, named human incident
owner, verifiable W02 release artifact pin, reviewer acceptance of this integrated candidate, changed
UI visual review if any affected screen is activated, production verification and release sign-off.

## 5. Worker outputs consumed

- D6 `W02_PROVENANCE_INTEGRATION_WORKER.md`: pin eligibility, ancestry, migration provenance and
  checklist adopted above; pin `5cb87f5` remains invalid and no substitute release pin is invented.
- D1 `W01_JUARA_RELEASE_CRITERIA_RECONCILED.md`: 7 old findings reclassified
  HISTORICAL_DEFECT_RESOLVED; NEXT slice conditions N1–N8 with evidence needed/verification/owner
  lane adopted as the gate list for this integrated candidate; Academy AC01–AC07 decisions and the
  86-group baseline preserved; no weighted percent.
