# Perpustakaan template konten

Pusat template Reels (9:16) dan carousel (4:5) untuk banyak merek. Tidak terhubung ke aplikasi Publisio yang berjalan; hanya berkas sumber.

Susunan: `brands/<merek>/` adalah satu paket mandiri (mesin render, pemeriksa layout, `brand.js` untuk merek, `logo/`, `fonts/`, `img/`, `specs/` contoh isi). `INDEX.json` mendaftar semua template (id, nama, jenis cerita, format, merek, berkas spec, pratinjau). Merek baru: salin `brands/stadione/` ke `brands/<merek-baru>/`, ganti `brand.js`, `logo/`, `fonts/`, hapus foto dan spec contoh, lalu tambahkan entri ke `INDEX.json`. Cara memakai: lihat `brands/stadione/README.md`.

Aturan foto: hanya lisensi terbuka, kredit tampil di layar (lihat CREDITS.md di tiap merek).
