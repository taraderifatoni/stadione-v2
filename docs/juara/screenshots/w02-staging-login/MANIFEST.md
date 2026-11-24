# W02 staging screenshot manifest (partial, phased)

| File | Phase | Source / build | Route | Role | State | Time |
|---|---|---|---|---|---|---|
| 01-owner-juara-1440.png | earlier isolated-Auth login, OLD green/gold shell | W02 @29b354b / `3mPmiFbpRTc7e8lSHuXBd` | `/juara` | owner.qa (real session) | club/playbook query FAILED, misleading "Belum ada klub"/0/Aktif | 24 Nov 2026, before QA role repair |
| 02-owner-fresh-1440.png | after first role attempt, still failing | W02 @29b354b / same build | `/juara` | owner.qa | RED "Data belum bisa dimuat" banner STILL PRESENT — NOT an error-gone receipt | 24 Nov 2026 |
| 03-cobalt-unverified-1440.png | cobalt-palette candidate, no tunnel | W02 current / `P0wCmoB6FhB2QHiHuCTPD`, PID 96604, cwd W02, port 3202 | `/juara/login` (redirect) | no session in this browser session | login page, cobalt primary; not authenticated | 24 Nov 2026 |
| 04-cobalt-login-1440.png | same as 03, labelled separately | same | `/juara/login` | no session | login page cobalt | 24 Nov 2026 |

These are **partial/failure evidence**, not the final visual package. The accepted W03 cobalt
shell tokens were copied into the W02 candidate; final authenticated 1440/1024/768/390(+375)
screens with correct club context and negative controls are still pending. No fake-cookie session.
