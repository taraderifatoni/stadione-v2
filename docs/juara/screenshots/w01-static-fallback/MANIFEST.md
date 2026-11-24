# W01 static maintenance fallback — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-static-maintenance-runbook` — standalone static artifact `96eb6470…`; no app/build ID |
| Lingkungan | Owned loopback static server :3216 only. No Next legacy app, Supabase/PostgREST, provider, credentials or deploy. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + 390 full-page. PNG_INDEX has SHA256/dimensions (5/5). |
| Konteks | Static Indonesian maintenance information page; no payment data or actions. |
| Bukti | `docs/execution/rehearsals/static-fallback/evidence.log`, `assertions.log`, `access-ledger.jsonl`, `W01_MANAGER_RUNBOOK.md`, `PROGRESS_ROLLUP_86_GROUPS.md`. |
| Pemeriksaan PM | All 5 images opened. Copy is legible at four widths, no clipping of actionable text, no payment/VOID/confirmation controls, no financial totals. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Availability tradeoff only; not data compatibility, rollback or release approval. |

| File | State | Viewport |
|---|---|---|
| static-maintenance-1440/1024/768/390.png | maintenance information page | four widths |
| static-maintenance-390-full.png | same copy with full mobile scroll | 390 full page |

Provider sandbox/idempotency, named incident ownership and production release remain OPEN.

## Independent OwnerRep review — 2026-11-25
Opened all five listed images; hash verification 5/5. Static maintenance visual/content: scoped PASS at all four widths and full mobile. Burgundy maintenance-only deviation accepted; not JUARA palette acceptance. Runtime readiness CHANGES REQUIRED (malformed target crashes server, normalized traversal allowed, vacuous CSP assertion). See main repository `docs/execution/OWNER_REP_W01_STATIC_MAINTENANCE_AUDIT.md`. No release/production approval.

## OwnerRep technical closure — 2026-11-25
Static runtime corrections at04c74ae independently pass29/29 checks and same-PID survival. HTML/hash-indexed5PNG unchanged; prior personally inspected visual acceptance preserved. Prepared local static fallback ACCEPTED; production ingress activation/release not approved. See main `docs/execution/OWNER_REP_W01_STATIC_RUNTIME_ACCEPTANCE.md`.
