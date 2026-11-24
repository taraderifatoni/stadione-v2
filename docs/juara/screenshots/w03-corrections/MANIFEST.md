# MANIFEST — W03 corrections (runtime gate, modal, responsive)

Worktree `/home/taradfs/.local/share/opencode/worktree/bcc306/w03-premium-d3`.
Capture 24 Nov 2026 (Asia/Jakarta, UTC+7), headless Chromium via `agent-browser 0.33.1`.

| Field | Value |
|---|---|
| Build ID | `eNPdCH4xPIXoedharQzL5` — same artifact used for gate proof and screenshots |
| Gate | `scripts/juara/verify_harness_gate.sh`: flag off 404 / flag on 200 on BOTH routes, `SAME_ARTIFACT_GATE_PASS` |
| Server | `next start -p 3106`, `JUARA_REVIEW_HARNESS=1`, loopback; production-mode build |
| Routes | `/juara/review/shell` (real shell, synthetic club/season context), `/juara/preview/boardroom` (labelled squad preview) |
| Role | synthetic harness, no authenticated session ("Tidak masuk"); auth unchanged |
| Dataset | 3 synthetic decisions, 4 synthetic players; no real finance/child data |
| Viewports | 1440×900, 1024×768, 768×1024, 390×844, 375×812; viewport + full-page where noted |
| Colors | `contrast.csv`: 10 passing threshold checks + 1 informational decorative border (1.18) |

## Frames (all opened by PM before this manifest)

- `01/02` shell 1440 viewport + full: club/season context, loaded state, no selection.
- `03` shell 1440 inspector with **Tutup inspector** control.
- `04/05` shell 1024 viewport + full: **compact rail** (icons only), inspector retained.
- `06/07` shell 768 viewport + full: sidebar hidden, single canvas + menu button (drawer nav).
- `08/09` shell 390 top viewport + full: bottom nav at viewport edge; full page proves scroll continuation.
- `10` drawer open with keyboard focus on first nav item (`getAttribute('aria-label')` = "Tutup dan kembali" after open, Tab moved focus into drawer).
- `11` Escape pressed: focus restored to trigger `aria-label="Buka navigasi"`.
- `12/13` shell 375 viewport + full.
- `14` squad 1440 viewport: page now identifies as "Preview Skuad — data sintetis".
- `15` squad loading state (skeletons + honest "Tidak ada baris pada tampilan ini").
- `16` squad selected Player Charlie, inspector populated.
- `17/18` squad 390 top + full with inspector open/closed context.
- `19` squad 375 viewport.

## Notes / remaining

- Palette direction (navy/neutral/cobalt) accepted by reviewer for continuation; not final Owner approval.
- No authenticated Owner/SD role screenshots — separate W02 isolated-Auth gate; harness explicitly labelled.
- Browser-history Back is not claimed; only in-app close/backdrop/Escape were implemented and tested.
- No production deploy, no paid spend, no backend expansion.
