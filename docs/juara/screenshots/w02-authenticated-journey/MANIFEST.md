# W02 authenticated JUARA journey — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w02-authenticated-journey` — source `f5f3a88f8f5de0b49555e8d6d828d052bf6a805b`, build `eKTToPan_VZNQUhyxX-wz` |
| Lingkungan | Local isolated candidate `http://127.0.0.1:3206` (PID 187585, cwd W02 worktree); proxy `127.0.0.1:3199`; loopback tunnels 13999→GoTrue 3999 / 13103→PostgREST 3103 (DB `w02_app_stage`); isolated QA identities only. NOT production. |
| Capture | 24 Nov 2026, Asia/Jakarta (UTC+7); headless Chromium via agent-browser 0.33.1; zoom 100%; viewport screenshots + one full-page (`owner-vision-390-full.png`). |
| Konteks | Real login in three separate browser sessions: `owner.qa@w02.test` (QA Club/OWNER/Liga 2), `sd.qa@w02.test` (QA Club/SPORTING_DIRECTOR/Liga 2), `other.qa@w02.test` (Other Club/OWNER/Liga 3). Routes `/juara` (dashboard) and `/juara/vision` (wizard, save/conflict/recovery). Dataset = isolated QA fixture; no real club/contract/personal data; no token/password in any artifact. |
| Acuan | `docs/juara/OWNER_REP_TECHNICAL_PLAN.md`, `docs/juara/design/boardroom-prototype.html`, accepted W03 premium shell (navy `#101827`, neutral, cobalt). |
| Bukti | See image table below. Functional/API evidence: `docs/juara/rehearsal-logs/w02-authenticated-journey-evidence.log`, `docs/juara/rehearsal-logs/w02-authenticated-tenant-assert.log`. |
| Deviasi | One minor cosmetic wrap of the "Simpan draf" label in the recovered 1440 state (see PM checks). No data/state/priority deviation. This package is REAL authenticated app capture, explicitly distinct from earlier local synthetic review fixtures (`w02-dashboard-states`, `w02-staging-login`). |
| Pemeriksaan PM | All 19 images opened and inspected. No clipping, overlap or horizontal overflow; responsive navigation correct; role/club context present at all viewports; premium palette preserved; conflict and recovery states clear. One minor non-blocking wrap noted. |
| Review | OwnerRep opened all 19 images on 24 Nov 2026. PARTIAL: captured dashboard/context layout accepted; full W02 journey and wizard visual acceptance CHANGES REQUIRED. See `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W02_AUTHENTICATED_VISUAL_AUDIT.md`. |

## Images

| File | Route | Role | State | Viewport |
|---|---|---|---|---|
| owner-dashboard-1440.png | /juara | owner | loaded, QA Club/OWNER/Liga 2 | 1440x900 |
| owner-dashboard-1024.png | /juara | owner | loaded, collapsed icon sidebar | 1024x768 |
| owner-dashboard-768.png | /juara | owner | loaded, 2-column cards | 768x1024 |
| owner-dashboard-390.png | /juara | owner | loaded, hamburger nav | 390x844 |
| owner-dashboard-375.png | /juara | owner | loaded, narrow mobile | 375x812 |
| owner-vision-390.png | /juara/vision | owner | wizard loaded, "Draf dimuat" | 390x844 |
| owner-vision-390-full.png | /juara/vision | owner | wizard full-page, no clipping | 390x844 (full) |
| owner-vision-conflict-1440.png | /juara/vision | owner | VERSION_CONFLICT banner + "Muat versi terbaru" | 1440x900 |
| owner-vision-recovered-1440.png | /juara/vision | owner | server version loaded + "Pulihkan edit lokal" notice | 1440x900 |
| sd-dashboard-1440.png | /juara | sd | loaded, QA Club/SPORTING_DIRECTOR | 1440x900 |
| sd-dashboard-1024.png | /juara | sd | loaded, collapsed sidebar | 1024x768 |
| sd-dashboard-768.png | /juara | sd | loaded, 2-column cards | 768x1024 |
| sd-dashboard-390.png | /juara | sd | loaded, hamburger nav | 390x844 |
| sd-dashboard-375.png | /juara | sd | loaded, narrow mobile | 375x812 |
| other-dashboard-1440.png | /juara | other | loaded, Other Club/OWNER/Liga 3 | 1440x900 |
| other-dashboard-1024.png | /juara | other | loaded, collapsed sidebar | 1024x768 |
| other-dashboard-768.png | /juara | other | loaded, 2-column cards | 768x1024 |
| other-dashboard-390.png | /juara | other | loaded, hamburger nav | 390x844 |
| other-dashboard-375.png | /juara | other | loaded, narrow mobile | 375x812 |

## Notes

- "Draf tersimpan" (save success) was observed live in the owner session and is recorded in the evidence log before the conflict was induced; the persisted draft (`revision 1`, then `2`) is the reload proof.
- Foreign-club denial is proven by `CROSS_TENANT_OWNER_READ status=200 rows=0 denied=True` in the tenant assertion (a clean empty-row denial, not 500/404/network failure).
- The proxy fix (`agent:false`, `connection:close`) was required because alternating keep-alive 502s made API assertions flaky; it changed no application source and no screenshot pixels.
