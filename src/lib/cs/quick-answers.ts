/**
 * Jawaban cepat tetap (tanpa AI, tanpa biaya, tidak bisa mengarang).
 * Dipakai di Pusat Bantuan sebelum pelanggan membuka percakapan dengan tim.
 * Hanya memuat hal yang sudah pasti benar di produk; hal yang bergantung kebijakan venue diarahkan ke tim.
 */
export interface QuickAnswer { id: string; scope: "venue" | "merch" | "umum"; q: string; a: string; topic: string; keywords: string[] }

export const QUICK_ANSWERS: QuickAnswer[] = [
  { id: "bayar-konfirmasi", scope: "venue", topic: "booking_bayar", q: "Saya sudah bayar, kenapa booking belum terkonfirmasi?",
    a: "Konfirmasi berjalan otomatis setelah pembayaran diterima, biasanya dalam hitungan menit. Cek status di Booking Saya. Kalau lebih dari 15 menit belum berubah, buka percakapan dengan tim dan pilih booking Anda supaya kami langsung periksa.",
    keywords: ["bayar", "sudah transfer", "konfirmasi", "pending", "belum terkonfirmasi"] },
  { id: "booking-batal-otomatis", scope: "venue", topic: "booking_bayar", q: "Booking saya hilang atau dibatalkan sendiri",
    a: "Slot yang belum dibayar ditahan sebentar lalu dilepas otomatis supaya orang lain bisa memesan. Kalau Anda sudah membayar tetapi booking batal, tim kami cek dan pastikan Anda mendapat slot pengganti atau pengembalian dana.",
    keywords: ["hilang", "dibatalkan", "batal sendiri", "kadaluarsa"] },
  { id: "ubah-jadwal", scope: "venue", topic: "booking_jadwal", q: "Bagaimana mengubah jadwal booking?",
    a: "Buka Booking Saya, pilih booking yang ingin diubah, lalu hubungi tim dari tombol Bantuan di booking itu. Ubah jadwal bergantung pada ketersediaan lapangan, jadi sebaiknya jauh-jauh hari.",
    keywords: ["ubah jadwal", "ganti jam", "reschedule", "pindah"] },
  { id: "pesanan-merch", scope: "merch", topic: "merch_status", q: "Bagaimana melihat pesanan jersey saya?",
    a: "Buka halaman Akun di Merch untuk melihat tahap pesanan: dibayar, produksi, sampai dikirim. Kalau lewat dari estimasi, buka percakapan dan pilih pesanan itu, tim langsung memeriksa ke mitra produksi.",
    keywords: ["pesanan jersey", "status pesanan", "sampai mana", "produksi", "kirim"] },
  { id: "merch-cacat", scope: "merch", topic: "merch_cacat", q: "Barang yang datang cacat atau tidak sesuai",
    a: "Mohon maaf. Buka percakapan, pilih pesanan Anda, dan ceritakan singkat apa yang kurang pas. Kami hubungkan langsung ke mitra produksi untuk perbaikan atau penggantian.",
    keywords: ["cacat", "rusak", "salah", "tidak sesuai", "kurang"] },
  { id: "akun-lupa", scope: "umum", topic: "umum_akun", q: "Lupa kata sandi",
    a: "Di halaman Masuk pilih Lupa sandi, lalu ikuti tautan yang dikirim ke email Anda. Kalau email tidak masuk, cek folder spam atau buka percakapan dengan kami.",
    keywords: ["lupa sandi", "lupa password", "tidak bisa masuk", "login"] },
]

/** Cocokkan teks bebas ke jawaban cepat; hasil kosong berarti perlu tim. */
export function matchQuickAnswers(text: string, limit = 3): QuickAnswer[] {
  const t = text.toLowerCase()
  if (t.trim().length < 3) return []
  return QUICK_ANSWERS
    .map((qa) => ({ qa, score: qa.keywords.filter((k) => t.includes(k)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.qa)
}
