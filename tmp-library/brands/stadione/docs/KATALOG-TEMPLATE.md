# Katalog 20 template (gaya A: miring tebal, merah/putih/hitam, tanpa kertas)

Cara pakai: salin spec contoh di `specs/`, ganti teks, foto (lisensi terbuka, kredit di layar), lalu `python3 build.py`, `node check.js <spec>` (Reels) atau `node checkc.js <spec>` (carousel), render, beri suara. Semua bagian merek (nama, akun, logo, warna, font, CTA) ada di `brand.js`; templat memakai token yang diisi `build.py`, jadi proyek lain cukup mengganti `brand.js` dan folder `logo/`.

Jenis adegan Reels (`type`): cover (atlet cut-out di depan wordmark), keynum, versus, timeline, moment, catatan, cta, tanggal, bars, peringkat, mitos, tanya.
Jenis slide carousel: cover, point (angka besar), data (batang), keynum, catatan, cta, peringkat, mitos, langkah, tanggal, tanya.

## 10 template Reels
| # | Template | Urutan adegan | Spec contoh |
|---|---|---|---|
| R1 | Biografi | cover, moment, keynum, timeline, moment x2, catatan, cta | eko.js |
| R2 | Komparatif tiga nama | cover, bars x3, moment, catatan, cta | motogp.js |
| R3 | Investigatif data | cover, bars, keynum, versus, moment, catatan, cta | sea.js |
| R4 | Deep / peta angka | cover, keynum, versus, timeline, moment x2, catatan, cta | medali.js |
| R5 | Rekap tahun | cover, moment x6, keynum, moment, versus, catatan, cta | recap2026.js |
| R6 | Kalender acara | cover, tanggal xN, catatan, cta | pre2027.js |
| R7 | Peringkat top 5 | cover, peringkat, keynum, catatan, cta | tpl-r07-peringkat.js |
| R8 | Mitos atau fakta | cover, mitos x2, keynum, catatan, cta | tpl-r08-mitos-fakta.js |
| R9 | Kuis tebak | cover, tanya x2, keynum skor, cta | tpl-r09-kuis.js |
| R10 | Profil klub/tim | cover, keynum, timeline, versus, moment, cta | tpl-r10-profil-tim.js |

## 10 template carousel (4:5, margin aman 36 px)
| # | Template | Spec contoh |
|---|---|---|
| C1 | Investigatif | car-invest.js |
| C2 | Biografi | tplc-c02-biografi.js |
| C3 | Komparatif | tplc-c03-komparatif.js |
| C4 | Kalender | tplc-c04-kalender.js |
| C5 | Peringkat top 5 | tplc-c05-top5.js |
| C6 | Mitos atau fakta | tplc-c06-mitos-fakta.js |
| C7 | Rekap tahun | tplc-c07-rekap-tahun.js |
| C8 | Kuis | tplc-c08-kuis.js |
| C9 | Panduan langkah | tplc-c09-panduan.js |
| C10 | Profil atlet | tplc-c10-profil-atlet.js |

Aturan layout: lihat ATURAN-LAYOUT.md. Teks contoh di template tpl-* hanya placeholder.
