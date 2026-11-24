# W03 Corrections Evidence — audit `OWNER_REP_W03_SHELL_AUDIT.md`

Branch `feat/pod/J1/W03-premium-d3`, worktree
`/home/taradfs/.local/share/opencode/worktree/bcc306/w03-premium-d3`.
Status: **Review** — PM evidence only, reviewer must re-open fresh images. Palette direction
preserved as accepted; D3/production still not accepted.

1. **Runtime gate**: both routes now `export const dynamic = "force-dynamic"`. Persisted
   `scripts/juara/verify_harness_gate.sh` proves SAME build `eNPdCH4xPIXoedharQzL5` returns
   404 with flag unset and 200 with `JUARA_REVIEW_HARNESS=1`, on both routes. Log
   `docs/juara/rehearsal-logs/w03-gate.log` contains `SAME_ARTIFACT_GATE_PASS`.
2. **Modal keyboard**: Escape closes, Tab/Shift+Tab contained in drawer, background
   `.ju-sidebar/.ju-main` get `inert`, body scroll locked, deterministic focus restore to the
   trigger. Browser receipts: after open active element = close button; after Tab focus stayed
   in drawer; after Escape focus = "Buka navigasi". No browser-history Back claim.
3. **Responsive**: 1024 = compact icon rail; 768 = no sidebar, single canvas + drawer;
   390/375 = drawer navigation, inspector close/back, selection retained. Club/season context
   labelled synthetic; squad page identifies itself correctly.
4. **Evidence**: 19 fresh PNGs (viewport + full-page, 1440/1024/768/390/375) in
   `docs/juara/screenshots/w03-corrections/`; contrast extended to error/nav/badge text
   (10 threshold checks pass + 1 informational decorative check). All 19 opened by PM.

Full `npm run build` exit 0. No backend expansion, no deploy, no paid spend.
