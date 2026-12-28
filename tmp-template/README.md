# Template konten sosial (Reels 9:16 dan carousel 4:5)

20 template (10 Reels, 10 carousel) bergaya miring tebal, merah/putih/hitam, tanpa kertas. Merek pertama: Stadione. Semua bagian merek ada di satu berkas, `brand.js`.

## Mulai
Butuh Node.js, Playwright (`npm i playwright`), Python 3 (+ opencv-python-headless<5 untuk pemeriksa wajah), ffmpeg.
1. `python3 build.py` membuat `mag2.html` (Reels) dan `car2.html` (carousel) dari `*.tpl.html` + `brand.js`.
2. Salin spec contoh di `specs/` (daftar di `docs/KATALOG-TEMPLATE.md`), ganti teks dan foto.
3. Periksa: `node check.js <spec>` (Reels) atau `node checkc.js <spec>` (carousel).
4. Lihat per adegan: `node shot2.js <spec>` / `node shotc2.js <spec>` (hasil di `work/`).
5. Render Reels: `node render.js 0 99999 <spec>` (24 fps) lalu ffmpeg; SFX: `python3 audio2.py '[[mulai,akhir],...]' out.wav`.

## Ganti merek
Edit `brand.js` (nama, akun, warna, font, logo, teks ajakan) dan isi folder `logo/`. Template tidak memuat apa pun yang khusus Stadione.

## Isi
- `specs/` contoh isi: eko (biografi), motogp (komparatif), sea (investigatif), medali (deep), recap2026, pre2027 (kalender), tpl-r07..r10, car-invest, tplc-c02..c10.
- `docs/ATURAN-LAYOUT.md` aturan layout, `docs/KATALOG-TEMPLATE.md` daftar template, `katalog/` gambar katalog.
- `CREDITS.md` kredit dan lisensi foto.

Tidak ada kunci, alamat server, atau id akun di repo ini. Cara mengirim video ke platform posting tidak termasuk.
