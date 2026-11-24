# W01 real authenticated POS staging journey — visual manifest

| Field | Value |
|---|---|
| Checkpoint | `w01-pos-journey` — app source `cbdae7f894823298195bb8c47e437810d245fe9a` + this package's POS fixes; build `WDjW-01EcSyeC6VJM1MRk` |
| Lingkungan | Local isolated candidate `127.0.0.1:3210` via loopback host-rewrite `:3211` (`Host: pos.stadione.pro`); proxy `:3209`; PostgREST `:3113`; owned DB `w01_pos_stage_final` with full migration set through MIG16. Deterministic no-live provider adapter (`PAYMENT_PROVIDER_STUB=1`, `JUARA_STAGING=1`). NOT production. |
| Capture | 25 Nov 2026, Asia/Jakarta (UTC+7); headless Chromium via agent-browser 0.33.1; zoom 100%; viewport + targeted full-page. `PNG_INDEX.json` records per-PNG SHA256, dimensions and mtime (filesystem write proxy; exact wall-clock capture times not invented). |
| Konteks | Real isolated QA login `staff.qa@w01.test` (real GoTrue token, no fake cookie), venue owner on `qa-pos-venue` with OPEN shift. QA venue/court/slot/booking fixture only; no real customer/contract data; no token/password in artifacts. |
| Acuan | `docs/execution/PAYMENT_CONTAINMENT.md`, `docs/execution/W01_EVIDENCE.md`, POS runtime UI itself. POS maroon/dark palette is native to the POS app, distinct from the JUARA navy shell. |
| Bukti | `docs/execution/rehearsals/w01-pos-journey-evidence.log`, `docs/execution/rehearsals/w01_pos_stage_setup.log`, `docs/execution/rehearsals/w01_pos_build.log`, `PNG_INDEX.json`. |
| Deviasi | Report/shift TOTAL includes pending and refunded DOKU amounts (exclusion gate OPEN). Provider-failure UI message is a raw JSON-parse error (fails closed but ugly). Refund-failure proof is API/DB only; `08-refund-ui-1440.png` is a generic refund UI state. No new UI redesign beyond scoped receipt-amount + stub-URL fixes. |
| Pemeriksaan PM | All 20 images opened individually. Pending receipt shows canonical invoice, Rp 150.000 and correct 3209 stub link after fix; report shows settled/VOID rows; layouts clean at every viewport; no horizontal clipping observed. Mislabelled captures corrected; stale pre-fix receipt removed. |
| Review | VISUAL REVIEW PENDING — reviewer must open actual images. Functional claims are scoped to the sanitized logs/source, not an independent replay. Not release approval; provider sandbox and app/schema rollback remain OPEN. |

## Images

| File | State | Viewport |
|---|---|---|
| 01-dashboard-1440.png | staff login, venue QA POS Venue, shift OPEN, slot selected | 1440x900 |
| 01-dashboard-1024.png / 768.png / 390.png / 390-full.png | same initial state at responsive widths | 1024x768 / 768x1024 / 390x844 / 390x844 full |
| 02-doku-selected-1440.png | DOKU payment method selected | 1440x900 |
| 03-pending-invoice-1440.png / 1440-full.png / 1024.png / 768.png / 390.png | pending checkout receipt, canonical invoice, Rp 150.000, stub link, "Menunggu Pembayaran" | 1440x900 / 1440x900 full / 1024x768 / 768x1024 / 390x844 |
| 04-provider-failure-1440.png / 390.png | provider failure: no receipt, checkout-gagal message | 1440x900 / 390x844 |
| 05-settled-report-1440.png / 1024.png / 768.png / 390.png and 05-report-final-1440.png | shift report after settled callback / final state with VOID row | 1440x900 / 1024x768 / 768x1024 / 390x844 / 1440x900 |
| 06-refund-pending-390.png | report after refund attempt pending | 390x844 |
| 07-refund-success-390.png | report with "VOID Rp 150.000" after refund settled | 390x844 |
| 08-refund-ui-1440.png | generic refund UI state (NOT failure proof) | 1440x900 |

## Notes
- Stub checkout URL uses env `PAYMENT_STUB_BASE_URL` (default 127.0.0.1:3199); this run used 3209 so the link resolves against the owned loopback proxy.
- No production account, key, schema, deployment, live transaction or paid service was used.

## Independent OwnerRep review — 2026-11-25
CHANGES REQUIRED. All 20 original PNGs opened; 20/20 hashes/dimensions match. Pending-invoice amount/status layout accepted. Refund UI fail-open, totals/status, fixture privileges/ownership and failure UX require correction. See `/home/taradfs/stadione-v2/docs/execution/OWNER_REP_W01_POS_JOURNEY_AUDIT.md`. No release approval.
