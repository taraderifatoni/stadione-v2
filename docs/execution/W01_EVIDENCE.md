# W01 Rework Evidence — payment route correctness (S3, PM interim)

Alamat audit `docs/execution/OWNER_REP_W01_W03_AUDIT.md` (main). **CHANGES REQUIRED → rework**,
bukan merge/deploy. Semua temuan audit ditutup di branch ini.

## 1. Perbaikan per temuan audit

| # | Audit finding | Perbaikan | Bukti |
|---|---|---|---|
| 1 | literal `\n` + contoh Request-Target | `join("\n")` newline nyata; `DOKU_CALLBACK_TARGET="/api/payment/callback"`; KAT Python independen | `tests/fixtures/doku-notification-kat.json`, test KAT |
| 1b | Checkout FAILED regresi paid→failed | `nextPaymentStatus` mengabaikan FAILED CHECKOUT; `paid/refunded` terminal tidak mundur | test status + SQL assertion #4 |
| 2 | owned bookingId, arbitrary referenceId | `canonicalReference` menolak konflik ID; create route hanya satu referensi typed; semua field dari DB | test create conflict/amount/unauthorized |
| 3 | marker sebelum write; any DB error → 200 | RPC atomik `process_doku_notification`: INSERT … ON CONFLICT attempt, `FOR UPDATE`, validasi, transisi, **baru** `processed`; error → 500/503 | migration + SQL assertion #1–#4 |
| 4 | POS filter tidak bukti 1 invoice = 1 txn | `invoices.invoice_number → pos_transaction_id` eksak; `payment_details || jsonb` (preserve keys) | `posTransactionForInvoice` test + SQL assertion #1 |
| 5 | refund FAILED/PROCESSING tetap refunded | state machine `settled/pending/failed`; PROCESSING → 202 tanpa tulis lokal; idempotency key `REFUND-<txn>` | test refund 3 jalur + SQL unique key |
| 6 | test helper self-sign | tes **route-level** lewat `make*POST` + `PaymentDb` fake, + KAT eksternal + RPC DB nyata | `payment-route.test.ts` |

Source default endpoint juga diperbaiki: `target` default kini route aktual, bukan
`/payments/notifications`. Amount/currency diambil dari payload dan dicocokkan dengan
`payment_records.amount` (tanpa kolom currency: IDR di-assert eksplisit).

## 2. Perintah & hasil (24 Nov 2026)

| Command | Result |
|---|---|
| `node --import ./tests/alias-register.mjs --test tests/juara/*.test.ts` | **97/97 pass** (80 lama + 17 baru) |
| `npx tsc --noEmit` (filter file W01) | 0 error |
| Migration rehearsal DB throwaway `w01_rehearsal` (VPS, bukan produksi) | `MIGRATIONS_OK` |
| RPC assertions (success, duplicate, mismatch, FAILED-ignore, refund key) | `RPC_ASSERTIONS_OK` |
| Rollback rehearsal (drop objek migrasi ini) | `ROLLBACK_COMPATIBLE`, tabel baseline utuh |

Catatan: `CREATE EXTENSION pg_cron` dijalankan dengan baris dihapus pada **copy rehearsal**
karena pg_cron hanya boleh di DB `postgres`; file migrasi asli di repo tidak diubah.
SSH sempat timeout sekali, lalu berhasil; tidak ada operasi terhadap DB produksi.

## 3. Batas

- Tidak ada deploy, migrasi produksi, transaksi riil, atau kredensial dicetak.
- RPC dan route baru **belum** dilepas ke produksi; payment risk masih aktif sampai gate.
- Reviewer wajib membuka bukti ini; PM tidak self-accept.
- Worktree: `/home/taradfs/.local/share/opencode/worktree/bcc306/w01-payment-safety`,
  branch `feat/pod/S3/W01-payment-safety`.
