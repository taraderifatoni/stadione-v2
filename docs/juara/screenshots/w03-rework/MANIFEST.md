# MANIFEST — W03 rework visual evidence

Checkpoint `w03-rework-shell`. Captured 24 Nov 2026 from the **running production-mode build**
(`npm run start`, not dev server; no dev badge). Worktree
`/home/taradfs/.local/share/opencode/worktree/bcc306/w03-premium-d3`.

| Field | Value |
|---|---|
| Source SHA | `8542319` (branch `feat/pod/J1/W03-premium-d3`) |
| Build ID | `rywEjyKCqqwyL9iLFnCYr` (`npm run build` exit 0, full project) |
| Server | `JUARA_REVIEW_HARNESS=1 next start -p 3106`, localhost only |
| Routes | `/juara/review/shell` (real WorkspaceShell + synthetic boardroom), `/juara/preview/boardroom` (separate labelled squad preview) |
| Environment | production-mode Next server; env `.env.local` present; REST/child data not used by these harness pages |
| Role | **synthetic review harness, no authenticated session** — shell shows "Tidak masuk"; no production role claim |
| Dataset | 3 synthetic decisions + 4 synthetic players, clearly labelled; no real club/finance/child data |
| Viewports | 1440×900, 1024×768, 768×1024, 390×844 at 100% zoom, full-page |
| Gate | review routes return `notFound()` unless `JUARA_REVIEW_HARNESS=1`; auth unchanged |

## Frames

| File | Viewport | State | PM observation |
|---|---|---|---|
| 01-shell-loaded | 1440 | real navy sidebar/header/tabs, no selection | pass; shell structure visible |
| 02-shell-selected | 1440 | decision row selected + 400px inspector | pass; distinct from 01 |
| 03-shell-empty | 1440 | empty state | pass; no misleading row instruction |
| 04-shell-error | 1440 | error state | pass; no state mutation |
| 05-shell-loaded | 1024 | split view | pass |
| 06-shell-loaded | 768 | stacked shell + inspector | pass |
| 07-shell-loaded | 390 | mobile bottom nav | pass |
| 08-shell-drawer | 390 | mobile drawer open, backdrop | pass; nav items visible |
| 09-shell-back | 390 | drawer closed / back | pass; context retained |
| 10-squad-loaded | 1440 | separate squad preview, no selection | pass |
| 11-squad-selected | 1440 | Player Delta selected | pass |
| 12-squad-focus | 1440 | real Tab focus on row, `:focus-visible` true | pass; cobalt outline |
| 13-squad-390 | 390 | squad preview mobile | pass |

## Contrast (`contrast.csv`, measured by `scripts/juara/measure_contrast.mjs`)

All 8 pairs pass: text/canvas 14.90, text/panel 16.27, muted/canvas 5.39,
action-on-cobalt 5.89, selected text 14.55, focus ring/canvas 5.39 (min 3.0),
banner text/navy 16.27, border/canvas 1.18 (informational).

## Deviations / remaining gate

- No real authenticated Owner/SD role screenshots: no authorised staging Auth session available.
  Harness is explicitly labelled and auth was **not** weakened. Reviewer must decide this separately.
- Palette cobalt/graphite remains candidate, not final Owner approval.
- No production deploy; no JUARA production screenshots claimed.
- PM opened all 13 images before this manifest; reviewer has not yet opened them. Status = PM-reviewed.
