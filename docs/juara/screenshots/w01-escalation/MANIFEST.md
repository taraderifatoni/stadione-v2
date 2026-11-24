# W01 truthful split escalation — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-escalation-invariants` — app `14b5d14`; build `ZstrXqUkcnwQUA5AwJK7Z` |
| Lingkungan | Isolated candidate :3210 via :3211; proxy :3209; PostgREST :3113; DB `w01_pos_stage_20261124214714_268919` built from MIG17/18/19. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + 390 full-page. PNG_INDEX has SHA256/dimensions (10/10). |
| Konteks | Real `staff.qa@w01.test` session. Confirmation denial induced by scoped `REVOKE EXECUTE` on MIG19 RPC, restored after capture. No live provider. |
| Bukti | `docs/execution/rehearsals/w01-escalation-evidence.log`, `w01-invariant-receipt/RECEIPT.log`, `w01_pos_stage_setup.log`. |
| Pemeriksaan PM | All 10 images opened. Denial and blocked notices name the venue manager with a booking reference; no raw permission/function text; no unavailable "Verifikasi Status" instruction in the cash path; one notice only; no clipped actionable copy; 390 full-page reaches bottom actions. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Not release approval. |

| File | State | Viewport |
|---|---|---|
| confirm-denied-1440/1024/768/390.png | tender saved, confirmation unresolved, manager escalation with booking ref | four widths |
| confirm-blocked-1440/1024/768/390.png | subsequent attempt blocked, payment still blocked, manager escalation | four widths |
| confirm-denied-390-full.png / confirm-blocked-390-full.png | same notices with bottom actions visible | 390 full page |

No production migration/deploy/live charge/spend. Manual escalation only — no automatic recovery
claimed. Provider sandbox, refund eligibility and app/schema rollback remain OPEN.
