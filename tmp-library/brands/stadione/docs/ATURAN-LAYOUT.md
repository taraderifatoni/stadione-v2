# Aturan layout Reels (540x960) dan pemeriksa otomatis

Aturan dari Tara (28 Des 2026):
1. Area isi: x 44..476, y 130..735. Kredit foto di y 740 (11px), tetap di dalam area aman. Bawah y>735 tanpa teks, tapi latar (foto/watermark) terus sampai tepi bawah.
2. Satu fokus per adegan (angka, wajah, atau satu baris besar). Elemen pendukung berdekatan, bukan terpisah atas-bawah.
3. Isi area aman; jangan ada ruang kosong besar. Margin kiri-kanan sama.
4. Font di satu setelan (brand.js: fonts.style = italic). Font A: Barlow Condensed ExtraBold miring, huruf besar, kotak sorot merah di kata kunci.
5. Latar: solid + watermark simbol Stadione, garis lapangan, foto stadion halftone, tahun raksasa. Tanpa kertas, tape, sobekan, koran.
6. Foto: hanya CC BY / CC BY-SA / CC0 / domain publik, kredit di layar; orang/tim harus benar. Wajah tidak boleh ditutup teks.
7. Gerak: variasi, tanpa getar; adegan bertetangga tidak memakai gerak/transisi utama yang sama.

## Pemeriksa otomatis
`node check.js <spec> [mag2.html]` (butuh playwright dan `pip install "opencv-python-headless<5"`). Untuk tiap adegan pada 45% dan 90% waktunya, memeriksa: teks bertumpuk dengan teks, teks keluar kotak aman (x 30..490, bawah 748), dan teks menutupi wajah (deteksi wajah Haar pada gambar tanpa teks). Keluaran akhir "CHECK: OK" atau daftar masalah. Wajah kecil di kerumunan bisa memberi peringatan palsu; periksa still-nya. Jalankan sebelum merender video, wajib untuk setiap template baru.
