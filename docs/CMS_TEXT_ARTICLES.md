# Artikel teks (tanpa Reels/footage)

Jalur terpisah dari engine Instagram. Tujuan: situs tetap punya berita walau slot Reels tertahan hak footage.

**Saklar** (`/opt/stadione/.env.production`):
- `CMS_TEXT_ARTICLES=off` (default): tidak menulis apa pun.
- `draft`: menulis dan menyimpan sebagai DRAFT untuk ditinjau di admin CMS.
- `auto`: langsung PUBLISHED.
- `CMS_TEXT_ARTICLES_PER_DAY` (default 2), `CMS_TEXT_ARTICLE_MODEL` (default claude-haiku-5-5), wajib `ANTHROPIC_API_KEY`.

**Aturan** (`src/lib/cms/text-article-policy.ts`, diuji di `tests/text-article-policy.test.ts`):
dua penerbit independen, setiap paragraf menunjuk sumber, angka dan kutipan harus ada di sumber, tidak menyalin 12 kata berurutan, daftar sumber (URL) di akhir artikel, gambar hanya aset merek Stadione sampai ada foto berizin.

**Uji tanpa menulis:** `POST /api/internal/cms/text-articles` body `{"dry_run":true}` dengan secret worker. Mengembalikan pratinjau, tidak menyimpan.

**Timer:** `deploy/stadione-text-articles.timer` (belum diaktifkan; aktifkan setelah mode diputuskan).

# Cek rilis
`scripts/ops/verify-release.sh <dir>` gagal bila skrip/berkas CMS tidak ada. Dipasang sebagai `ExecStartPre` di unit publish dan text-articles; jalankan juga sebelum memindah symlink `/opt/stadione-current`. Unit content-engine dan trend-sync hanya ada di VPS: tambahkan `ExecStartPre` yang sama.

# Sumber topik sepak bola Indonesia
`src/lib/cms/football-feeds.ts`: RSS detik (Liga Indonesia, Sepakbola), CNN Indonesia Olahraga, Liputan6 Bola. Hanya judul dan tautan dibaca dari feed; teks artikel dibaca sekali untuk menulis ringkasan orisinal dengan tautan sumber. Ganti daftar lewat `CMS_FOOTBALL_FEEDS`.
Aturan hormat situs: robots.txt dicek (juga untuk ClaudeBot sebelum teks dikirim ke penulis AI); `antaranews.com` dikecualikan karena syaratnya melarang pengambilan otomatis/AI untuk isi artikel. Syarat RSS detik, CNN Indonesia dan Liputan6 tidak tertulis eksplisit: sebaiknya dikonfirmasi ke redaksi sebelum mode `auto`.
