# W01 final recovery corrections — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-finalfix` — source `9a44af0`; build `vRcKID3wyzrOM8fsufv-k` |
| Lingkungan | Isolated candidate `:3210` via `:3211`; proxy `:3209`; PostgREST `:3113`; DB `w01_pos_stage_20261124204700_252847` built from migrations incl. MIG17 active-reservation + MIG18 terminal resolve. NOT production. |
| Capture | 25 Nov 2026 (UTC+7); agent-browser 0.33.1; 1440/1024/768/390. PNG_INDEX records SHA256/dimensions. |
| Konteks | Real `staff.qa@w01.test` session; terminal verification states from server-owned records, no live provider. |
| Acuan | `OWNER_REP_W01_PRODSHAPE_AUDIT.md`, `docs/execution/W01_EVIDENCE.md`. |
| Bukti | `docs/execution/rehearsals/w01-finalfix-evidence.log`, `w01_pos_stage_setup.log`, `w01-pos-fixture-assertions.log`, `PNG_INDEX.json`. |
| Deviasi | Paid state captured at 1440/390; failed/unavailable at all four widths. No unchanged panel recapture for its own sake. |
| Pemeriksaan PM | All 10 images opened. Terminal notices distinct and readable with reference, no clipping. |
| Review | VISUAL REVIEW PENDING — reviewer opens actual images. Not release approval. |

| File | State | Viewport |
|---|---|---|
| verify-paid-1440.png / -390.png | "Pembayaran terverifikasi lunas (ref …)" | 1440x900 / 390x844 |
| verify-failed-1440/1024/768/390.png | "Pembayaran ditolak server (ref …)" | four widths |
| verify-unavailable-1440/1024/768/390.png | "Verifikasi gagal dihubungi… jangan bayar ulang", panel retained | four widths |

No production migration/deploy/live charge/spend. Sandbox, exact refund eligibility and
app/schema rollback remain OPEN.

## Independent OwnerRep review — 2026-11-25

All 10 images opened; hashes and dimensions verified 10/10. Unavailable state accepted visually at four widths. Paid/failed terminal state CHANGES REQUIRED: terminal notice remains inside unresolved header/warning/verify panel. Overall W01 not accepted. Full findings and bounded next task: `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_FINAL_RECOVERY_CORRECTIONS_AUDIT.md`. Independent suite 164/164; no production approval.
