# OwnerRep frontend implementation — shared dashboard

Source: `bfc4fe273a9d62d476f55220b0c883852fff7823` (build source). Builds on PM shared-view commit3bcfe1a; OwnerRep code commits f3bca6c and bfc4fe2.
Build: `eKTToPan_VZNQUhyxX-wz`, production-mode Next start.
Route: http://127.0.0.1:3211/juara/review/dashboard-states. Local synthetic fixture, no authenticated role/session. QA Club/OWNER labels are fixture data. Same JuaraDashboardView is imported by real /juara page.
Browser: HeadlessChrome151 on Linux via agent-browser, browser timezone Asia/Jakarta, zoom100%, viewport sizes below. Capture timestamps UTC below (WIB=UTC+7). No masks/crops. Full-page AND viewport originals retained. Review sheets are labelled resized composites, not substitute originals.
Reference: OWNER_REP_TECHNICAL_PLAN.md, D3_PREMIUM_VISUAL_BRIEF.md, VISUAL_ACCEPTANCE_STANDARD.md. Navy/neutral/cobalt retained.

Implementation: real retry callback; stale membership hidden outside ready state; explicit independent failures; validated rendered API fields; keyboard-scrollable contained table; aligned icons. No backend/RLS/Auth changes by OwnerRep.

Validation: dashboard13/13, all W02 tests92/92, full build exit0. Browser checks30/30 no document overflow. Fixture retry error->loading->data, no remaining alert. At375 table focused, ArrowRight advances scrollLeft40, documentWidth375. Same final build harness200 on3211,404 on3212 flag-off; /juara307 login in both (no cookie). See gate-receipt.json. Fixture retry simulates data recovery; real authenticated network retry is still pending.

Visual implementation self-review: opened five review sheets spanning ALL30 full-page renders, inspected states/counts/spacing/mobile wrapping; previous detached icons corrected and all captures regenerated on final build. Loading/error/empty/data and independent errors consistent. Table intentionally scrolls inside card on mobile. No clipping/overlap observed. Independent PM review requested; because OwnerRep implemented this slice, this is NOT independent production acceptance. Full authenticated workspace/Owner/SD integration remains pending.

## Images

| State | Viewport | Viewport image | Full page | UTC capture |
|---|---|---|---|---|
| loading | 1440×900 | [loading-1440.png](loading-1440.png) | [full](loading-1440-full.png) | 2026-11-24T13:38:20.730649+00:00 |
| error | 1440×900 | [error-1440.png](error-1440.png) | [full](error-1440-full.png) | 2026-11-24T13:38:21.076883+00:00 |
| empty | 1440×900 | [empty-1440.png](empty-1440.png) | [full](empty-1440-full.png) | 2026-11-24T13:38:21.313555+00:00 |
| data | 1440×900 | [data-1440.png](data-1440.png) | [full](data-1440-full.png) | 2026-11-24T13:38:21.555248+00:00 |
| club-error | 1440×900 | [club-error-1440.png](club-error-1440.png) | [full](club-error-1440-full.png) | 2026-11-24T13:38:21.815794+00:00 |
| playbook-error | 1440×900 | [playbook-error-1440.png](playbook-error-1440.png) | [full](playbook-error-1440-full.png) | 2026-11-24T13:38:22.026252+00:00 |
| loading | 1024×768 | [loading-1024.png](loading-1024.png) | [full](loading-1024-full.png) | 2026-11-24T13:38:22.226282+00:00 |
| error | 1024×768 | [error-1024.png](error-1024.png) | [full](error-1024-full.png) | 2026-11-24T13:38:22.417261+00:00 |
| empty | 1024×768 | [empty-1024.png](empty-1024.png) | [full](empty-1024-full.png) | 2026-11-24T13:38:22.597252+00:00 |
| data | 1024×768 | [data-1024.png](data-1024.png) | [full](data-1024-full.png) | 2026-11-24T13:38:22.814316+00:00 |
| club-error | 1024×768 | [club-error-1024.png](club-error-1024.png) | [full](club-error-1024-full.png) | 2026-11-24T13:38:22.983067+00:00 |
| playbook-error | 1024×768 | [playbook-error-1024.png](playbook-error-1024.png) | [full](playbook-error-1024-full.png) | 2026-11-24T13:38:23.133856+00:00 |
| loading | 768×1024 | [loading-768.png](loading-768.png) | [full](loading-768-full.png) | 2026-11-24T13:38:23.377637+00:00 |
| error | 768×1024 | [error-768.png](error-768.png) | [full](error-768-full.png) | 2026-11-24T13:38:23.540241+00:00 |
| empty | 768×1024 | [empty-768.png](empty-768.png) | [full](empty-768-full.png) | 2026-11-24T13:38:23.705557+00:00 |
| data | 768×1024 | [data-768.png](data-768.png) | [full](data-768-full.png) | 2026-11-24T13:38:23.854977+00:00 |
| club-error | 768×1024 | [club-error-768.png](club-error-768.png) | [full](club-error-768-full.png) | 2026-11-24T13:38:24.013870+00:00 |
| playbook-error | 768×1024 | [playbook-error-768.png](playbook-error-768.png) | [full](playbook-error-768-full.png) | 2026-11-24T13:38:24.155012+00:00 |
| loading | 390×844 | [loading-390.png](loading-390.png) | [full](loading-390-full.png) | 2026-11-24T13:38:24.316937+00:00 |
| error | 390×844 | [error-390.png](error-390.png) | [full](error-390-full.png) | 2026-11-24T13:38:24.449036+00:00 |
| empty | 390×844 | [empty-390.png](empty-390.png) | [full](empty-390-full.png) | 2026-11-24T13:38:24.579806+00:00 |
| data | 390×844 | [data-390.png](data-390.png) | [full](data-390-full.png) | 2026-11-24T13:38:24.675244+00:00 |
| club-error | 390×844 | [club-error-390.png](club-error-390.png) | [full](club-error-390-full.png) | 2026-11-24T13:38:24.795372+00:00 |
| playbook-error | 390×844 | [playbook-error-390.png](playbook-error-390.png) | [full](playbook-error-390-full.png) | 2026-11-24T13:38:24.935491+00:00 |
| loading | 375×812 | [loading-375.png](loading-375.png) | [full](loading-375-full.png) | 2026-11-24T13:38:25.091618+00:00 |
| error | 375×812 | [error-375.png](error-375.png) | [full](error-375-full.png) | 2026-11-24T13:38:25.215552+00:00 |
| empty | 375×812 | [empty-375.png](empty-375.png) | [full](empty-375-full.png) | 2026-11-24T13:38:25.364509+00:00 |
| data | 375×812 | [data-375.png](data-375.png) | [full](data-375-full.png) | 2026-11-24T13:38:25.485807+00:00 |
| club-error | 375×812 | [club-error-375.png](club-error-375.png) | [full](club-error-375-full.png) | 2026-11-24T13:38:25.614366+00:00 |
| playbook-error | 375×812 | [playbook-error-375.png](playbook-error-375.png) | [full](playbook-error-375-full.png) | 2026-11-24T13:38:25.763818+00:00 |

Keyboard: [table-keyboard-375.png](table-keyboard-375.png).
