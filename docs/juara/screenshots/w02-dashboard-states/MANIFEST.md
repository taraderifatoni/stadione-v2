# LOCAL VISUAL FIXTURE — real shared dashboard component (not authenticated evidence)

Build `HKgKEmzDgWW_y0ks6MgDu` — SAME artifact used for gate proof:
`GATE off=404 on=200 build=HKgKEmzDgWW_y0ks6MgDu`. Route
`http://127.0.0.1:3205/juara/review/dashboard-states`, server flag `JUARA_REVIEW_HARNESS=1`;
normal `/juara/*` auth unchanged, no synthetic cookie. Capture 24 Nov 2026 ~20:3x WIB (UTC+7),
headless Chromium 0.33.1, zoom 100%, full-page.

Presentation now comes from the REAL shared component `src/components/juara/JuaraDashboardView.tsx`,
used by the production `/juara` page too. Fixture only injects labelled data; no parallel mock UI.

20 frames: states loading/error/empty/data × viewports 1440×900, 1024×768, 768×1024,
390×844, 375×812. PM opened 12 representative frames across all states/viewports; reviewer
must open all 20 before any visual acceptance. This is still a LOCAL fixture — no authenticated
tenant, RLS or production data is proven.

State semantics in pixels: loading = ellipsis + "Memuat…"; error = red verification banner with
"Status klub tidak tersedia"/playbook "—"; empty = "Belum ada klub" + 0 playbooks; data =
"Selamat datang, QA Club" + Liga 2 + 2 playbook rows with count 2.
