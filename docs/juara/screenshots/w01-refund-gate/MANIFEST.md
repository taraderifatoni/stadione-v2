# W01 refund gate — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-refund-authoritative-gate` — app `95faecf`; build `J5Aq24Bks4Ivq20RgL-pL` |
| Lingkungan | Owned disposable candidate :3210 via :3211; proxy :3209; PostgREST :3113; DB `w01_pos_stage_20261124221114_277548`, owner `w01-pos-stage-20261124T221114Z_277548`. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 (+ two 1440 lookup-error states). PNG_INDEX has SHA256/dimensions (14/14). |
| Konteks | Real `staff.qa@w01.test` POS session, Report tab, VOID → Konfirmasi Refund. Provider responses from local no-live staging adapter only; ledger recorded in rehearsal evidence. |
| Bukti | `docs/execution/rehearsals/w01-refund-gate/evidence.log`, `refund-sql.log`, `invariant-owned.log`, `stub-ledger.jsonl`, `concurrent-response.json`. |
| Pemeriksaan PM | All 14 images opened. Pending/unknown, ineligible and reconciled-success notices legible at four widths; rejected/unknown states show NO success claim; no raw provider text; no clipping. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Not release approval. |

| File | State | Viewport |
|---|---|---|
| refund-lost-pending-1440/1024/768/390.png | null-ID response lost: durable pending attempt, no settlement | four widths |
| refund-ineligible-1440/1024/768/390.png | preflight rejects unpaid source, zero provider submission | four widths |
| refund-success-1440/1024/768/390.png | authoritative lookup/reconcile → exactly one finalize | four widths |
| refund-refund_lookup_unavailable-1440.png | unavailable lookup → unknown, no settlement | 1440 |
| refund-refund_lookup_conflict-1440.png | contradictory lookup → mismatch, no settlement | 1440 |

No production migration/deploy/live charge/spend. Local adapter proof only; provider sandbox,
rollback compatibility, manual runbook and release approval remain OPEN.
