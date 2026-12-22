# Payload artikel stok (6)
POST ke /api/internal/cms/text-articles/draft dengan `Authorization: Bearer $CMS_DRAFT_TOKEN`.
Dry run dulu: tambahkan `"dry_run": true` (jq '.dry_run=true') -> tidak menyimpan, hanya mengembalikan `issues` atau html.
Contoh (dari VPS, jangan cetak token):
  for f in *.json; do jq '.dry_run=true' $f | curl -s -X POST http://127.0.0.1:3011/api/internal/cms/text-articles/draft -H "Authorization: Bearer $CMS_DRAFT_TOKEN" -H 'content-type: application/json' -d @- | jq -c '{saved,issues}'; done
Simpan sungguhan: tanpa dry_run (butuh CMS_TEXT_SCHEDULE=on dan CMS_DRAFT_PER_DAY=6). publish_at = 18:00 WIB; ubah sesuai thread Reels (Arema bisa bergeser).
Server mengambil ulang sumber sendiri; sumber yang ditolak robots atau teksnya tidak cocok akan muncul di `issues` -> kabari thread artikel (saya ganti sumber).
