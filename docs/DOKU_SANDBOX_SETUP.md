# DOKU sandbox — booking payment setup

Env vars (server):
- `DOKU_ENVIRONMENT=sandbox` only for testing; unset or `production` = api.doku.com (live, unchanged behavior)
- `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY` — from DOKU sandbox dashboard
- `NEXT_PUBLIC_APP_URL_PUBLIC` — base URL for the return page (default https://stadione.pro)
- `DOKU_NOTIFICATION_PATH` — optional; default `/api/payment/callback`

DOKU dashboard: set Notification URL to `<public host>/api/payment/callback`. The signature is verified against that path.

Flow: /booking → POST /api/booking/create (server price, slot, DOKU checkout) → DOKU page → webhook `/api/payment/callback` confirms booking. `GET /api/payment/status?bookingId=` reconciles with DOKU when the webhook is late.

Migration `20261221000001_booking_payment_integrity.sql` adds an overlap exclusion constraint on bookings — run the duplicate check in its header first.

Known gaps: POS booking + fitness pages still insert bookings/members from the browser; bookings RLS still lets a user UPDATE own row (status/price); /api/cron/* unauthenticated.

## Guard database (24 Des 2026)
Migrasi `20261224000001` (PR 34) dan `20261224000002` memasang trigger: pengguna biasa tidak bisa INSERT booking/membership, tidak bisa mengubah harga/status booking selain membatalkan, tidak bisa mengaktifkan membership tanpa bayar, dan tidak bisa menulis paket kunjungan. Tes SQL lokal: `tests/db/user-guards.setup.sql` lalu `tests/db/user-guards.sql` (Postgres 16 dengan stub `auth.uid()`).
