/** Alasan penolakan pendaftaran venue yang bisa dipilih admin. Kunci disimpan, teks ditampilkan ke pendaftar. */
export const REJECT_REASONS: Record<string, string> = {
  data_incomplete: "Data venue belum lengkap. Kirim ulang dengan nomor WhatsApp dan alamat yang jelas.",
  not_reachable: "Kami belum berhasil menghubungi nomor WhatsApp yang kamu isi.",
  out_of_scope: "Venue belum sesuai dengan jenis olahraga yang kami layani saat ini.",
  duplicate: "Venue ini sudah terdaftar. Hubungi pengelola awalnya atau tim kami.",
}
