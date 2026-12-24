# Runbook: timers (pembayaran, Merch, reminder)

Semua timer HANYA diaktifkan setelah kode PR 43/44 live dan Tara menyetujui (ketik di thread). Server: `/opt/stadione-current` via `stadione.service`, port 3011. Tidak ada timer yang aktif otomatis dari deploy.

## Prasyarat (cek tanpa menampilkan nilai)
- `/opt/stadione/.env.production` berisi `CMS_WORKER_SECRET` (atau `CRON_SECRET`) dan, untuk Merch, `MERCH_WORKER_SECRET`. Cek: `grep -c '^MERCH_WORKER_SECRET=' /opt/stadione/.env.production`. Per cek 2026-12-24 produksi: `CMS_WORKER_SECRET` terisi, `CRON_SECRET` dan `MERCH_WORKER_SECRET` KOSONG. Sebelum timer Merch: `printf 'MERCH_WORKER_SECRET=%s\n' "$(openssl rand -hex 32)" >> /opt/stadione/.env.production` lalu `systemctl restart stadione` (nilai tidak boleh ditampilkan atau dicatat). Timer Merch tanpa secret gagal dengan pesan jelas.
- Migrasi PR 43 (`20261224000003`) dan PR 44 (`20261225000003`) sudah terpasang.

## 1. Pembayaran (tiap 3 menit)
```
cp deploy/stadione-payment-reconcile.{service,timer} /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now stadione-payment-reconcile.timer
```
Uji: `systemctl start stadione-payment-reconcile.service; journalctl -u stadione-payment-reconcile -n 20`. Tanpa secret endpoint menjawab 401. Aman dijalankan berulang (compare-and-set).

## 2. Merch (tiap 5 menit)
```
cp deploy/stadione-merch-worker.{service,timer} /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now stadione-merch-worker.timer
```
Antrian `merch_reconcile_queue` kosong saat ini; timer hanya menjaga pembayaran Merch yang webhook-nya telat.

## 3. Reminder (sehari sekali, 10:00 WIB)
Timer lama `stadione-reminder` menembak port 3000 tanpa auth (tidak jalan). Ganti:
```
systemctl disable --now stadione-reminder.timer
cp deploy/stadione-reminders.{service,timer} /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now stadione-reminders.timer
```
Kontrol agar tidak menumpuk: hanya booking `confirmed` dengan tanggal besok (WIB), satu pengingat per booking per hari (dicek ke tabel notifications), timer sehari sekali dan `Persistent=false` (tidak mengejar jadwal yang terlewat). Pengingat membership hanya untuk sisa 7/3/1 hari. Hanya data Stadione (tabel bookings/members) dan jenis notifikasi Stadione. Jangan uji dengan menjalankan service pada jam acak: kirim nyata ke pengguna.

## Rollback
`systemctl disable --now <nama>.timer` lalu hapus file unit. Tidak ada perubahan data.
