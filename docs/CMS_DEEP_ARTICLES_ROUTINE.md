# Artikel mendalam (investigatif, profil/biografi): rutinitas penulis

Penulisnya sesi Claude terjadwal, bukan layanan di server. Hasil masuk sebagai **DRAFT saja**; manusia yang menerbitkan dari admin CMS.

## Intake (draft-only)
`POST https://stadione.pro/api/internal/cms/text-articles/draft` dengan `Authorization: Bearer $CMS_DRAFT_TOKEN`.
`CMS_DRAFT_TOKEN` adalah rahasia tersendiri (bukan `CMS_WORKER_SECRET`): hanya bisa membuat draf, tidak bisa menerbitkan/mengubah/menghapus. Batas `CMS_DRAFT_PER_DAY` (default 3).

Body: `{"genre":"DEEP","article":{"title","dek","paragraphs":[{"heading","text","source_ids":["s1"]}]},"sources":[{"id":"s1","url":"https://...","title":"..."}],"dry_run":false}`.
Server mengambil sendiri teks tiap sumber (robots.txt dicek, `antaranews.com` ditolak) lalu menjalankan aturan yang sama dengan jalur otomatis. Balasan 422 berisi `issues` yang harus diperbaiki.

## Aturan genre DEEP (`text-article-policy.ts`)
6-20 paragraf, 700-2800 kata, minimal 3 sumber yang benar-benar dirujuk. Angka dan kutipan langsung harus ada di sumber atau merupakan hasil `calculations`. Tidak menyalin 12 kata berurutan. Teks artikel TIDAK boleh menyebut nama media sebagai rujukan ("menurut detik", "dikutip dari Liputan6", dst.); kutipan tetap menyebut orangnya. Klaim sensitif (diduga, korupsi, tersangka, dst.) butuh dua sumber independen atau sumber resmi. Sumber disimpan di `editorial_meta.sources_full` untuk pemeriksaan fakta, tidak ditampilkan di halaman.

Body tambahan: `calculations: [{"label","inputs":[{"name","value","source_id"}],"formula":"W/G*100","result":46.8,"unit":"%"}]` (minimal 2; tiap masukan harus muncul di teks sumbernya, rumus dihitung ulang server, hasilnya harus muncul di artikel) dan `fact_check.derived` (minimal 3). Paragraf boleh membawa `table: {caption, header, rows}`.

## Gaya: berangkat dari pertanyaan kritis (standar Tara, 2026-12-22)
Artikel bukan rangkuman berita. Mulai dari pertanyaan yang diperdebatkan penggemar ("kenapa Arema selalu pilih pelatih Brasil? terbukti berhasil atau gagal? berapa win rate pelatihnya?"), jawab dengan data kita sendiri (tabel, win rate, perbandingan, riwayat), ambil sikap yang didukung angka, atau katakan terus terang bahwa data belum cukup. Pembaca harus sampai pada "ohh, ternyata begitu". Artikel harus abadi (tanpa "kemarin", "minggu ini") dan menawarkan sudut pandang lain. Contoh: `/mnt/project-files/pr16/contoh-artikel-mendalam-v2.md`.

## Aturan narasi (Tara, 2026-12-22, setelah versi 3)
- Cerita, bukan laporan. Pilih satu benang merah yang menarik pembaca (mis. "Arema mencari Robert Alberts berikutnya"), buka dengan adegan atau kontras yang mencolok, tiap bagian memunculkan pertanyaan yang dijawab bagian berikutnya, tutup dengan kalimat yang tertinggal. Angka mendukung kalimat, bukan didaftar.
- Jangan menceritakan keterbatasan data di artikel ("tidak tersedia", "kami tidak menemukan", "datanya timpang", "itu hanya dugaan"). Catatan itu masuk lampiran pemeriksaan fakta. Bila celah membuat klaim menyesatkan, persempit klaim ke yang data tutup penuh atau buang; cari dulu datanya bila penting bagi cerita.
- Maksimal 2 tabel, hanya bila pembaca ingin membandingkan. Buang bagian yang keluar dari benang merah.
- Ambil sikap tegas di mana angka mendukung; jangan melindungi diri di setiap paragraf.
- Sebelum menjelaskan hasil sebuah periode, periksa peristiwa besar yang membentuk periode itu (bencana, sanksi, pandemi, kompetisi dihentikan). Bila sensitif atau di luar cakupan artikel, jangan jadikan periode itu bukti untuk klaim tentang pelatih/pemain; pilih periode lain.
- Uji dulu benang merah dengan hitungan pembanding (mis. jumlah pergantian pelatih klub juara vs klub lain, aturan hitung yang sama) dan laporkan bila tidak terbukti.
- Nada: judul, pembuka, dan penutup tidak boleh terdengar mengejek atau menyalahkan klub, pemain, atau suporter (risiko dibenci/diboikot suporter). Pakai pertanyaan yang memancing rasa ingin tahu (mis. "Kapan Arema juara lagi?"), bukan vonis (mis. "Arema ganti pelatih terus, juara tidak"). Fakta dan data tidak berubah.
- Bacakan keras seperti suporter: kalimat yang terdengar seperti catatan metodologi dibuang. Contoh: `/mnt/project-files/pr16/contoh-artikel-mendalam-v5.md`.

## Empat jenis artikel (rotasi)
Penulis memutar empat jenis. Semua mengikuti aturan narasi di bawah (cerita, satu benang merah, tanpa pengakuan data kurang, tanpa nama media). Jenis menentukan pertanyaan dan bentuk datanya. Satu per run; jangan dua jenis yang sama berturut-turut.
- **Deep**: satu pertanyaan penggemar dijawab dengan data kita sendiri dan satu benang merah. Contoh: `contoh-artikel-mendalam-v5.md` (pergantian pelatih Arema vs klub juara). Data: tabel, hitungan sendiri, pembanding antarklub dengan aturan hitung sama.
- **Investigatif**: bagaimana sebuah SISTEM bekerja (aturan, keputusan, siapa menetapkan, siapa diuntungkan), dibuktikan lewat dokumen dan data publik: pernyataan resmi, regulasi, tabel statistik. Contoh: `contoh-artikel-investigatif.md` (kuota pemain asing dan pencetak gol Indonesia). Aturan khusus: tidak menuduh orang bernama melakukan kesalahan kecuali temuan resmi menyatakannya; kasus individu dihindari, yang diselidiki adalah mekanismenya; sebutkan rantai keputusan (siapa mengusulkan, mengesahkan, mengunci).
- **Biografi**: satu tokoh olahraga diceritakan di sekitar satu pertanyaan atau titik balik, bukan riwayat hidup. Pilih tokoh dengan sumber kaya dan terdokumentasi; buang hal pribadi yang tidak melayani cerita; kutip hanya ucapan yang tercatat. Contoh: `contoh-artikel-biografi.md` (Taufik Hidayat, juara di hari yang menentukan). Data: rekor karier dibandingkan dengan sebaya, hasil di momen penentu.
- **Komparatif**: dua pihak atau lebih diukur dengan ukuran yang sama, ditutup dengan putusan yang jelas (dan satu catatan bila perlu). Contoh: `contoh-artikel-komparatif.md` (pelatih timnas sejak 2010). Aturan khusus: umumkan ukuran di awal, pakai satu sumber data untuk semua pihak, jangan ganti ukuran di tengah.
Variasi topik: sertakan cabang non-sepak bola; hindari topik yang bertumpu pada peristiwa sensitif yang tidak diminta pemilik.

## Prompt rutinitas (ringkas)
1. Pilih satu pertanyaan kritis yang diperdebatkan penggemar Liga Indonesia (boleh dipicu judul di feed, lihat `football-feeds.ts`, tetapi artikelnya tentang pertanyaan itu, bukan beritanya).
2. Kumpulkan data terstruktur dari halaman primer/publik (Wikipedia, situs resmi klub dan liga, tabel klasemen). Catat setiap angka mentah beserta sumbernya. Data yang tidak lengkap tidak diisi; tulis bahwa datanya belum lengkap atau tinggalkan. Jangan pakai antaranews.com.
3. Hitung sendiri (win rate, rata-rata, porsi) dan simpan masukan, rumus, hasil di `calculations`.
4. Tulis dengan kalimat sendiri, ambil sikap yang didukung angka. Tanpa nama media di dalam teks.
5. Kirim ke endpoint dengan `dry_run:true`; perbaiki sampai `issues` kosong; kirim lagi tanpa `dry_run`.
6. Satu artikel per run; jangan menulis topik yang judulnya mirip dalam 14 hari.
7. **Pass pemeriksaan fakta terpisah** (wajib): baca ulang dari awal dan bandingkan SETIAP angka, tanggal, hitungan, urutan, selisih, peringkat, dan klaim "terbanyak/terbaik ke-N" dengan sumber dan bagian lain artikel. Jangan menyimpulkan sebab dari data yang tidak menautkan keduanya (mis. tidak ada data siapa pelatih saat gelar tertentu). Hasil masuk `fact_check.derived`.
8. Baca ulang seperti Tara: apakah menjawab pertanyaan yang diperdebatkan fans, apakah ada sikap, apakah abadi?

Ritme usulan: 2 artikel per minggu, draf saja.

## Tayang terjadwal (artikel teks)
- Intake menerima `publish_at` (ISO, maksimal 40 hari ke depan) hanya bila `CMS_TEXT_SCHEDULE=on`. Baris disimpan `SCHEDULED`, bukan `PUBLISHED`.
- `publish-due` (timer yang sama dengan Instagram, `CMS_SCHEDULER_ENABLED=true`) menayangkan artikel teks `SCHEDULED` saat `scheduled_at` lewat.
- Tanpa `publish_at` artikel tetap `DRAFT`. Batas draf per hari: `CMS_DRAFT_PER_DAY` (default 3; naikkan ke 6 untuk mengisi stok sepekan).
- `/news` memakai paginasi `?page=N` (24 per halaman) dengan canonical dan rel prev/next; sitemap memuat semua artikel.
