# LOCAL VISUAL FIXTURE — dashboard states (not authenticated evidence)

Final build `JoyH3fS3lZrOG6e5EZ719`. Route `/juara/review/dashboard-states`, gated by server
env `JUARA_REVIEW_HARNESS`; same-build proof `SAME_BUILD_GATE off=404 on=200` (build
`PR37G8dirvqq3c8dBHTtQ` at gate proof; later builds re-captured). No synthetic auth cookie —
middleware skips only `/juara/review/` so the page's own flag decides 404 vs 200; normal
`/juara/*` auth is unchanged. Viewport 1440×900, zoom 100%, full-page, Asia/Jakarta, headless
Chromium 0.33.1, 24 Nov 2026. All four final images opened by PM.

| File | State | Observed |
|---|---|---|
| loading-1440.png | loading | ellipsis + "Memuat daftar playbook…" |
| error-1440.png | query failed | verification error, "Status klub tidak tersedia", playbook "—", no false empty/zero |
| empty-1440.png | ready-empty | "Belum ada klub"/"Tidak ada keanggotaan klub", 0 playbooks, no invented role |
| data-1440.png | ready-data | QA Club, "Liga 2", OWNER, playbook count 2 with two realistic rows |

This is a labelled LOCAL fixture. It does not prove authenticated tenant data, RLS or production
state. Required responsive captures (1024/768/390/375) and real authenticated journey remain pending.
