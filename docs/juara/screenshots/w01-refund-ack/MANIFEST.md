# W01 refund acknowledgement correction — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-refund-acknowledgement-correction` — app `54c2889`; build `07hTLGr62lJix4sRYsm1n` |
| Lingkungan | Owned disposable candidate :3210 via :3211; proxy :3209; PostgREST :3113; DB `w01_pos_stage_20261124222934_283716`, owner `w01-pos-stage-20261124T222934Z_283716`, exact-run bound. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390 + 390 full-page + one 1440 error state. PNG_INDEX has SHA256/dimensions (6/6). |
| Konteks | Real `staff.qa@w01.test` POS session. Pending outcome from local no-live adapter; finalize-error induced by scoped `REVOKE EXECUTE` from `service_role`, restored after capture. |
| Bukti | `docs/execution/rehearsals/w01-refund-ack/evidence.log`, `repro-after.log`, `sequential-replay.json`, `lost-response-replay.json`, `offline-replay.json`, `stub-ledger.jsonl`. |
| Pemeriksaan PM | All 6 images opened. Pending text is scoped to local confirmation and names a real manual action; no funds claim, no automatic recheck. Finalize-error state shows no success. No clipping. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Not release approval. |

| File | State | Viewport |
|---|---|---|
| refund-pending-truthful-1440/1024/768/390.png | corrected pending/unknown copy, no success claim | four widths |
| refund-pending-truthful-390-full.png | same copy with bottom actions visible | 390 full page |
| refund-finalize-unconfirmed-1440.png | finalize RPC unavailable → 503, no settlement | 1440 |

No production migration/deploy/live charge/spend. Local adapter proof only; provider sandbox,
manual runbook, rollback compatibility and release approval remain OPEN.

## Independent OwnerRep review — 2026-11-25

VISUALLY ACCEPTED for these six scoped pending/finalize-error states. All six actual PNGs opened and hash/dimensions verified. Pending text correctly scopes app confirmation and manual action; full-page mobile content inspected. Error shows no success. Minor nonblocking polish: translate finalize_error/retry diagnostics during next relevant copy change. Three previous HIGH reproductions independently closed; 189/189 tests. Not actual-provider or release acceptance. Audit: `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_REFUND_ACKNOWLEDGEMENT_AUDIT.md`.
