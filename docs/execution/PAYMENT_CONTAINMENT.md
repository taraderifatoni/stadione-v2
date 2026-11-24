# Opsi Containment Payment — disusun, TIDAK dijalankan

Konteks: audit W01 meminta opsi jika perbaikan aman tidak selesai cepat. Perbaikan kode
sudah ada di branch ini, tetapi **belum di-review/deploy**, jadi risiko produksi tetap ada.
Dokumen ini hanya rencana; tidak ada perubahan gateway, route, env, atau DB produksi.

## Opsi (pilih oleh Owner/CTO, bukan PM)

1. **Gateway/WAF block sementara** untuk `POST /api/payment/callback`, `/api/payment/create`,
   `/api/payment/refund` dari traffic publik. Dampak: checkout baru berhenti; transaksi pending
   tidak bisa diverifikasi sampai unblock. Perlu pengumuman operasional.
2. **Feature-flag route guard** di `src/middleware.ts` (P1 custodian): tolak 503 untuk ketiga
   path bila `PAYMENT_SAFETY_MODE=contain`. Lebih cepat, tapi mengubah file P1 dan butuh
   review P1 + deploy — bukan hotfix diam-diam.
3. **Proxy-level header check** di reverse proxy: verifikasi signature sebelum forward.
   Paling aman tapi butuh konfigurasi infra yang belum diverifikasi (UNKNOWN).

## Urutan bila disetujui

1. Owner/CTO memilih opsi dan menandatangani durasi + kriteria unblock.
2. Backup konfigurasi + rollback proof; rekam SHA artifact yang aktif.
3. Terapkan containment, smoke: endpoint ditolak, halaman checkout tanpa link menampilkan
   pesan jujur, tidak ada state mutation.
4. Setelah W01 di-review: deploy perbaikan, jalankan smoke signed/unsigned/replay/refund,
   baru unblock dengan monitoring 24 jam pertama.

## Yang TIDAK boleh dilakukan

- Tidak ada transaksi riil / exploit test / charge.
- Tidak ada perubahan env produksi atau route tanpa review.
- Tidak ada klaim bahwa containment sudah aktif.
