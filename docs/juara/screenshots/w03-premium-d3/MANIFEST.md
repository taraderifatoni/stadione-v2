# MANIFEST — W03 premium D3 visual evidence

Checkpoint: `w03-premium-d3`. Capture: 24 Nov 2026 ~14:45 WIB (UTC+7).
Capture tool: `agent-browser 0.33.1` on the **running** local app (not a static prototype).

## Identity metadata

| Field | Value |
|---|---|
| Source SHA | `5207fb50fff9d348d7fe55095acdfba07cc2d209` (branch `feat/pod/J1/W03-premium-d3`) |
| Build identity | Next `16.2.12`, Turbopack, dev server on port 3100. **No production build ID** — dev candidate only. |
| Route | `http://localhost:3100/juara/preview/boardroom` |
| Environment | local dev, `NODE_ENV=development`, `.env.local` present. Preview reads **no backend data**. |
| Role | none. Synthetic preview. Cookie `sb-preview-auth-token` used only to pass the middleware path guard; it is **not** a real authenticated role. |
| Dataset | 4 labelled synthetic players (`Player Alpha/Bravo/Charlie/Delta`), synthetic season 2026/27, synthetic club. No real club, finance, or child data. |
| Zoom | 100% on all captures. Full-page screenshots. |
| Mobbin references inspected | Revolut Business `d3c1e5c2-d211-477d-a7fe-96c853cf16df`; Deel `9f5af254-f966-4810-adbb-c428854523e3`; Whop `b1276866-b330-4964-b81d-2ffa4de5c7a0` (3 maksimal, sesuai brief). |

## Frames

| File | Viewport | State | Expected → actual |
|---|---|---|---|
| `01-loaded-1440.png` | 1440×900 | loaded | light canvas, legible headings, table + inspector → pass |
| `02-selected-1440.png` | 1440×900 | selected row | Player Delta selected, cobalt left-bar, inspector updates → pass |
| `03-loading-1440.png` | 1440×900 | loading | 3 skeletons, no stale table, inspector hidden → pass |
| `04-empty-1440.png` | 1440×900 | empty | "Belum ada pemain sintetis" → pass |
| `05-error-1440.png` | 1440×900 | error | red inline alert, no state mutation → pass |
| `06-keyboard-focus-1440.png` | 1440×900 | keyboard focus | real Tab presses; `:focus-visible` confirmed on row Player Bravo, cobalt outline → pass |
| `07-loaded-1024.png` | 1024×768 | loaded | two-column layout retained → pass |
| `08-loaded-768.png` | 768×1024 | loaded | inspector stacks below table, no clipping → pass |
| `09-loaded-390.png` | 390×844 | loaded | buttons full-width, inspector stacked, no overflow → pass |
| `10-inspector-390.png` | 390×844 | selected + inspector | Player Charlie inspector reachable, close/back context kept → pass |

## Deviations & honesty notes

- Next.js dev badge ("N", bottom-left) is visible in captures — dev-only artifact, absent in production build. Not part of the design.
- Palette is a **candidate**, not Owner-accepted. `graphite/navy/cobalt` from `D3_COLOR_REFERENCES.md`.
- Two defects found by PM during image review and fixed before final capture:
  1. `--ju-accent-dark` remained old green while `--ju-accent` moved to cobalt → corrected to `#2C46B4`.
  2. global app theme is dark, so `juara.css` canvas rendered black with near-invisible dark headings → `.ju-root` now uses `--ju-panel` (`#F3F5F8`).
- Initial capture via `127.0.0.1` failed hydration because Next dev blocks cross-origin dev resources; recaptured via `localhost` with hydration confirmed (`__react*` fiber present).
- No real KPI, no finance numbers, no child data. "Belum tersedia" shown where data does not exist.
- Reviewer (OwnerRep) has **not** opened these images yet. Status = PM-reviewed, pending visual acceptance. No deploy.
