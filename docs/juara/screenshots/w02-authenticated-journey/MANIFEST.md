# W02 authenticated JUARA journey — visual manifest (closure package)

| Field | Value |
|---|---|
| Checkpoint | `w02-authenticated-journey` closure — see two build generations below. |
| Lingkungan | Local isolated candidate, loopback only. Proxy `127.0.0.1:3199`; tunnels 13999→GoTrue 3999 / 13103→PostgREST 3103 (DB `w02_app_stage`). Isolated QA identities only. NOT production. |
| Capture | 24 Nov 2026, Asia/Jakarta (UTC+7); headless Chromium via agent-browser 0.33.1; zoom 100%; viewport plus targeted full-page/end-of-scroll. Per-file SHA256, dimensions and filesystem mtime in `PNG_INDEX.json`. Exact wall-clock capture times for the ORIGINAL 19 images are unavailable (historical); their mtime is a filesystem write proxy, never invented. New closure images were written at capture time; mtime is a close proxy. |
| Konteks | Real isolated QA logins in separate browser sessions: `owner.qa` (QA Club/OWNER/Liga 2), `sd.qa` (QA Club/SPORTING_DIRECTOR/Liga 2), `other.qa` (Other Club/OWNER/Liga 3). Routes `/juara`, `/juara/vision`, `/juara/playbooks`. QA fixture only; no real club/contract/personal data; no token/password in artifacts. |

## Build generations (do not conflate)

| Generation | Purpose | App source | Build ID | Candidate |
|---|---|---|---|---|
| Original 19 images (history, PASS layout) | first authenticated capture | `f5f3a88f8f5de0b49555e8d6d828d052bf6a805b` | `eKTToPan_VZNQUhyxX-wz` | `127.0.0.1:3206` PID 187585 |
| Closure images (previous submission) | corrected wizard copy/layout + full UI restore proof | `e9bbb0dc6139e2262294d3fb508c510db64723f8` | `pyfUDwLU8dfxR96r6CKvC` | `127.0.0.1:3207` PID 191727 |
| Role-aware images (CURRENT submission) | SD finance hidden + fail-closed actions + recovery copy | `e36508b36a9ae56569c347f6e2919b3ea7f17413` | `1PwUqmDDxE-EpmGO0oPw4` | `127.0.0.1:3208` PID 197588 |

`PNG_INDEX.json` records `generation`, `app_source` and `build_id` PER IMAGE (63 entries: 19 original,
36 closure, 8 role-aware). Do not attribute historical images to the current build.

Test-infra / rehearsal revision `1931b9e` is the prior evidence commit, NOT an app build pin.
Startup helper `w02_candidate_start.sh` prints current git HEAD with an existing `.next` build; the
independent attestation above is the `.next/BUILD_ID` plus build log `w02-closure-build.log`.

## Acuan
`docs/juara/OWNER_REP_TECHNICAL_PLAN.md`, `docs/juara/design/boardroom-prototype.html`, accepted W03 premium shell. Shell uses navy surfaces, neutral cards and cobalt primary; the ochre logo/active-edge accent is ALSO present — do not claim every accent is cobalt.

## Bukti (functional/sanitized)
`docs/juara/rehearsal-logs/w02-role-aware-evidence.log` (current),
`docs/juara/rehearsal-logs/w02-closure-evidence.log`,
`docs/juara/rehearsal-logs/w02-closure-tenant-assert.log`,
`docs/juara/rehearsal-logs/w02-authenticated-journey-evidence.log`,
`docs/juara/rehearsal-logs/w02-authenticated-tenant-assert.log`,
`PNG_INDEX.json`, `OWNER_REP_W02_AUTHENTICATED_IMAGE_INDEX.json` (reviewer).

## Closure images (current build `pyfUDwLU8dfxR96r6CKvC`)

| State | Viewports | Files |
|---|---|---|
| Owner conflict (two-field, explicit instruction) | 1440/1024/768/390/375 | `closure-conflict-*.png`, `closure-owner-conflict-1440.png` |
| Owner server-loaded (green notice, no overwrite claim) | 1440/1024/768/390/375 | `closure-server-loaded-*.png`, `closure-owner-server-loaded-1440.png` |
| Owner local-restored (explicit restore only) | 1440/1024/768/390/375 | `closure-local-restored-*.png`, `closure-owner-local-restored-1440.png` |
| Owner saved / browser reloaded | 1440 | `closure-owner-saved-1440.png`, `closure-owner-reloaded-1440.png` |
| Wizard loaded (new Catatan copy) | 1024/768/390/375 + 390 full | `closure-wizard-loaded-*.png`, `closure-wizard-390-full.png` |
| SD wizard + finance step | 1440/390 | `closure-sd-vision-*.png`, `closure-sd-finance-step-*.png`, `closure-sd-finance-visibility-*.png` |
| Mobile below-fold + drawer open/close/focus | 390 | `closure-owner-dashboard-390-full.png`, `closure-owner-dashboard-390-bottom.png`, `closure-owner-drawer-open-390.png`, `closure-owner-drawer-closed-390.png`, `closure-owner-drawer-focus-390.png` |

## Role-aware images (CURRENT build `1PwUqmDDxE-EpmGO0oPw4`)
| File | Role | State | Viewport |
|---|---|---|---|
| role-sd-finance-hidden-1440.png | sd.qa | step 5 finance: NO equity input/value; explicit "Data finansial tidak ditampilkan..." note; only SCR field | 1440x900 |
| role-sd-finance-hidden-1024.png | sd.qa | same, icon rail | 1024x768 |
| role-sd-finance-hidden-768.png | sd.qa | same, aside stacked | 768x1024 |
| role-sd-finance-hidden-390.png | sd.qa | same, mobile | 390x844 |
| role-sd-finance-hidden-375.png | sd.qa | same, narrow mobile | 375x812 |
| role-owner-finance-distinct-1440.png | owner.qa | step 5 shows server equity `12345678900`, NOT the frontend default `15000000000` | 1440x900 |
| role-owner-conflict-status-1440.png | owner.qa | conflict banner with explicit "Klik Muat versi terbaru" | 1440x900 |
| role-owner-restored-status-1440.png | owner.qa | corrected restored status (local form, save still required) | 1440x900 |

## Deviasi / corrections
- Original accepted dashboard/palette captures preserved as history; not re-captured because source of those views did not change. Corrected narrative: at 1024 the shell shows an ICON RAIL; hamburger appears at narrower widths. One historical minor wrap ("Simpan draf") was fixed with scoped `.ju-wizard-save { white-space: nowrap }`; product copy no longer exposes "engine rumus"/"hardcode".
- Historical `closure-sd-finance-step-{1440,390}.png` are MISNAMED: pixels show step 4 "Filosofi Arsitektur Skuad", NOT finance. Retained as history with this annotation; real finance evidence is `closure-sd-finance-visibility-*` (old build) and `role-sd-finance-hidden-*` (current build).
- The earlier foreign REST PATCH 403 claim is SCOPED, not tenant-write proof: same-path control shows SD direct REST PATCH to its OWN club also returns 403 (table privilege). Tenant enforcement is claimed at the application interface (membership-derived clubId, own-positive PUT 200, cross-tenant READ 200 with 0 rows). No production permission relaxed.
- `Generate Playbook` remains clickable for SD but is fail-closed in the handler with a clear role message (direct API without equity returns 400); no invented equity is submitted or displayed.

## Pemeriksaan PM
All 19 originals, 36 closure and 8 role-aware images opened individually. No clipping, overlap, horizontal overflow or label wrap; conflict/server-load/restore/save/reload states readable and distinct; mobile full-page and drawer open/close/focus verified; role context and premium palette preserved. The previously HIGH SD finance defect is fixed: SD DOM/API/payload omit equity at every viewport, with no default flash; Owner sees a distinct server equity. Keyboard focus ring verified on drawer link. No critical/high defect found in current images.

## Review
2026-11-25 — Codex Owner Representative: VISUALLY ACCEPTED for current eight role-aware equity/recovery-copy images; all eight original PNGs opened, 63/63 index hashes/dimensions independently matched. Previous HIGH SD fabricated-equity finding closed. Previous accepted Owner restore/layout/mobile slices retained. Runtime claims remain scoped to inspected logs/source, not fresh reviewer browser replay. Not overall W02/P1/D3 or release approval. See `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W02_ROLE_AWARE_AUDIT.md`. Reviewer repaired stale recovery-test wording; targeted DTO/recovery/write tests now 17/17, with no app/build change.
