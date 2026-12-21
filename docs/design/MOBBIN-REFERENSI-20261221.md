# Referensi Mobbin — Stadione (2026-12-21)

Tujuan: mencari pola visual dari app sejenis (booking venue olahraga, membership fitness,
komunitas/akademi, toko apparel) untuk memperbaiki tampilan `stadione.pro` yang dinilai
"aneh" oleh Owner setelah shell publik + `/merch` disatukan.

Sumber: Mobbin MCP (`search_screens`, `search_flows`, `search_sections`), platform `web` + `ios`.

## Diagnosis: kenapa terasa aneh

Diukur dari screenshot produksi build `aR9_I7ZM3yqpfUL77WIYj`
(`docs/screenshots/public/public-merch-unify-20261220/prod-smoke-*`):

1. **Nol fotografi.** 24 venue aktif di database, **0 punya `photos`** (dicek read-only
   `venues.photos`), dan tidak ada satu pun komponen yang membaca field itu. Akibatnya
   "Venue Populer" = 6 baris kartu dengan ikon gedung identik → terbaca sebagai placeholder.
2. **Hero adalah banner marketing, bukan alat.** Kotak burgundy 240px berisi judul +
   subjudul + tombol "Cari venue" yang hanya me-link ke `/venues`. Tidak ada input,
   tanggal, lokasi, atau slot — padahal semua referensi menaruh alat itu di atas.
3. **Dua produk beda kelas.** `/merch` padat (render jersey, harga, palet, 4 langkah);
   `/` sparse dan tekstual. Shell sama, isi beda kepadatan → terasa disambung paksa.
4. **Tiga lapis chrome di desktop**: sidebar + TopBar (isinya hanya "Stadione" + bell +
   avatar) + subnav (khusus merch). Referensi memakai satu nav fungsional.
5. **Kontras kartu rendah.** `surface` gelap di atas hitam + border 1px → semua kartu
   terbaca sebagai slot kosong, bukan konten.
6. **3 quick action seragam** (ikon + label) terasa seperti menu setelan, bukan kategori.
7. **Tipografi flat**: hanya 16/14/12, headline 900 hanya di hero, tanpa eyebrow/meta/harga
   tegas — tidak ada ritme.
8. **Mobile monoton**: hero penuh → 3 kotak → 6 baris kartu identik, tanpa date strip,
   tanpa "dekat kamu", tanpa harga.
9. **Bug urutan hero `/merch` di mobile**: `.m-hero-art { order: -1 }` menaruh jersey di
   atas headline, sehingga layar pertama = gambar besar tanpa konteks.
10. **Subnav `/merch` mobile** pecah 2 baris (~100px) sebelum konten.

## Referensi terpilih

| # | App | Layar | Pola yang layak diambil | Pemetaan ke Stadione |
|---|-----|-------|-------------------------|----------------------|
| 1 | Sweatpals | [home feed](https://mobbin.com/screens/1949c8a0-4d8a-40b0-8599-3acf4fcebf7a) | Search + chip tanggal (`Today/Tomorrow/Wed 8…`) + kartu event berfoto dengan harga & avatar peserta; rail "Editor's Picks"/"Trending Now" | Model paling dekat: beranda = cari + tanggal + rail venue/kelas |
| 2 | Sweatpals | [schedule](https://mobbin.com/screens/05e9f0a6-db81-4efa-aa67-1ae733110c67) | Header ringkas, strip hari, baris jadwal dengan jam tebal + label harga di kanan | Ganti daftar venue monoton dengan jadwal/slot |
| 3 | SeatGeek | [home](https://mobbin.com/screens/a0a13460-2f91-43f8-bced-66987546b972) | Satu nav bar dengan search di tengah; hero foto gelap; rail kartu + "View All" + panah | Menghapus TopBar redundan, search jadi elemen utama |
| 4 | SeatGeek | [sports list](https://mobbin.com/screens/7cf18278-c317-4716-a39e-b1bef86a96d2) | Hero stadion gelap + kartu: nama venue, tanggal/jam, "From $24" | Kartu venue: kota + "mulai Rp X" + slot terdekat |
| 5 | OpenTable | [home](https://mobbin.com/screens/cd264605-ac4a-4a0c-b0bf-96c7a578e0c6) | Sapaan + baris konteks (orang · jam · lokasi), kartu foto horizontal dengan chip jam | "Booking hari ini" dengan chip jam langsung di kartu |
| 6 | Peerspace | [venue detail](https://mobbin.com/screens/a9737db9-6347-45e3-9d5b-e3ae079f83c4) | Foto besar, judul, "from $35/hr", "instantly confirmed", CTA lengket di bawah | Halaman `/venue/[slug]`: harga + konfirmasi instan + CTA sticky |
| 7 | Fresha | [venue detail](https://mobbin.com/screens/a659b05e-4558-4a00-827f-927eb225db13) | Foto, rating, "57 services available" + tombol "Book now" | Ringkasan lapangan/kelas + jumlah slot tersedia |
| 8 | Meetup | [community home](https://mobbin.com/screens/6399b60c-98d6-4e5b-bdfa-fd6b5f10bfe0) | Rail kiri berisi grup (bukan menu global), "Your events" berfoto, rail "For you" | Sidebar diisi komunitas/venue favorit, bukan daftar menu |
| 9 | Agoda | [home](https://mobbin.com/screens/c7f15fbb-f280-46e4-baf8-b1a5f0591549) | Tile kategori berupa kartu bergambar/ilustrasi, bukan kotak ikon seragam | 3 quick action jadi tile visual per cabang olahraga |
| 10 | Gymshark Training | [home](https://mobbin.com/screens/f0beec53-c6ab-4950-9326-19008fd5e3ca) | Tab segmen di atas + kartu foto besar "BOOK AN IRL CLASS" + CTA putih | Beranda mobile: segmen + satu kartu hero kelas/venue |
| 11 | Open | [schedule](https://mobbin.com/screens/98acffe8-688d-42b9-8a80-062fb23ab125) | Strip tanggal minimal, tile foto besar per kelas, "Book →" per baris | Slot booking dengan aksi jelas per baris |

## Kendala aset (penting)

`venues.photos` ada di skema (`database/00-schema.sql:19`) tetapi **kosong untuk 24 venue
aktif**. Jadi arah "marketplace berfoto" butuh salah satu:

- Owner upload foto venue asli, atau
- stok foto berlisensi per jenis venue (futsal, mini soccer, basket, gym) sebagai seed, atau
- sistem visual tanpa foto: tile gradien/ilustrasi brand per cabang olahraga (pola Agoda #9).

## Tiga arah yang bisa dipilih

- **A. Marketplace berfoto** (Sweatpals + SeatGeek + OpenTable): hero = foto + search +
  tanggal; kategori = tile gambar; venue = kartu foto + harga + slot. Butuh aset foto.
- **B. Komunitas/kelas** (Meetup + Gymshark): beranda = feed kelas/akademi/event, sidebar
  berisi komunitas, lebih sosial daripada katalog.
- **C. Rapikan tanpa aset baru**: pertahankan struktur, perbaiki kontras kartu, tile
  kategori ilustratif, ritme tipografi disamakan dengan `/merch`, plus perbaikan bug
  urutan hero dan subnav mobile `/merch`.

Status: **usulan**, belum ada perubahan kode. Perubahan UI apa pun setelah keputusan Owner
wajib menempuh `docs/VISUAL_ACCEPTANCE_STANDARD.md` (screenshot baru + review).
