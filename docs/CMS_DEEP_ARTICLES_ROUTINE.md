# Artikel mendalam (investigatif, profil/biografi): rutinitas penulis

Penulisnya sesi Claude terjadwal, bukan layanan di server. Hasil masuk sebagai **DRAFT saja**; manusia yang menerbitkan dari admin CMS.

## Intake (draft-only)
`POST https://stadione.pro/api/internal/cms/text-articles/draft` dengan `Authorization: Bearer $CMS_DRAFT_TOKEN`.
`CMS_DRAFT_TOKEN` adalah rahasia tersendiri (bukan `CMS_WORKER_SECRET`): hanya bisa membuat draf, tidak bisa menerbitkan/mengubah/menghapus. Batas `CMS_DRAFT_PER_DAY` (default 3).

Body: `{"genre":"DEEP","article":{"title","dek","paragraphs":[{"heading","text","source_ids":["s1"]}]},"sources":[{"id":"s1","url":"https://...","title":"..."}],"dry_run":false}`.
Server mengambil sendiri teks tiap sumber (robots.txt dicek, `antaranews.com` ditolak) lalu menjalankan aturan yang sama dengan jalur otomatis. Balasan 422 berisi `issues` yang harus diperbaiki.

## Aturan genre DEEP (`text-article-policy.ts`)
6-20 paragraf, 700-2800 kata, minimal 3 sumber yang benar-benar dirujuk, ada sepasang sumber independen; angka dan kutipan harus ada di sumber; tidak menyalin 12 kata berurutan; klaim sensitif tentang orang/lembaga (diduga, korupsi, tersangka, dst.) butuh dua sumber independen atau sumber resmi.

## Prompt rutinitas (ringkas)
1. Ambil 3-6 judul teratas dari feed Liga Indonesia (lihat `football-feeds.ts`), pilih satu tokoh/isu yang punya minimal 4 halaman independen: situs resmi klub/PSSI, Wikipedia, dan 2+ media berbeda. Jangan pakai antaranews.com.
2. Baca halaman utuh, tulis artikel dengan kalimat sendiri; kutipan persis; bila sumber berbeda pendapat, tulis perbedaannya.
3. Kirim ke endpoint dengan `dry_run:true`; perbaiki sampai `issues` kosong; kirim lagi tanpa `dry_run`.
4. Satu artikel per run; jangan menulis topik yang sudah ada (judul mirip dalam 14 hari).
5. **Pass pemeriksaan fakta terpisah** (wajib, setelah menulis): baca ulang artikel dari awal dan bandingkan SETIAP angka, tanggal, hitungan, urutan, selisih dan peringkat dengan sumber dan dengan bagian lain artikel itu sendiri. Perhatikan angka turunan (mis. skor 3-6 berarti kebobolan enam, bukan sembilan; urutan Santos-Caldas-Souza berarti Souza ketiga) dan bilangan yang ditulis dengan kata. Hasilnya dikirim sebagai `fact_check.derived: [{"claim":"...","basis":"dihitung dari sumber s4: 3-6"}]` (minimal 3 untuk DEEP); server menolak bila kosong. Validator juga menolak bilangan-kata yang tidak ada di sumber, tetapi tidak bisa menangkap salah hitung; pass ini yang menangkapnya.
Ritme usulan: 2 artikel per minggu, draf saja.
