# Stadione Merch visual evidence

- Captured at: 2026-12-20 (local QA stack)
- Commit: (see final report / git log at capture time)
- Environment: Next dev `http://localhost:3210` (`MERCH_CHECKOUT=enabled`, mock DOKU `http://127.0.0.1:3198`, Supabase shim `http://127.0.0.1:3199` PGlite)
- Routes smoke (HTTP 200, rendered HTML): `/merch`, `/merch/templates`, `/merch/studio/new`, `/merch/team/new`, `/merch/checkout`, `/merch/store`, `/merch/my`, `/merch/partner`, `/merch/admin`, `/merch/creator`, `/merch/sponsor`, `/merch/orders/00000000-0000-0000-0000-000000000000`
- Screenshot automation: blocked on this host — Playwright Chromium/headless-shell binaries present (`~/.cache/ms-playwright/chromium-1255`, `chromium_headless_shell-1255`) but cannot launch due to missing system libs (`libnspr4.so`, `libnss3.so`, `libnssutil3.so`, `libasound.so.2`); no system Chrome/Firefox installed. No screenshots could be rendered.
- Required viewports (per VISUAL_ACCEPTANCE_STANDARD/QA): 1440x900, 1024x768, 768x1024, 390x844, 375, 360, 1366, 1920 — **not captured** (blocker above). Manual/CI browser pass required before visual sign-off.
- Visual inspection: not possible without rendered screenshots; code review confirms black/white/lime token usage and responsive layout classes, but this is NOT visual acceptance.
