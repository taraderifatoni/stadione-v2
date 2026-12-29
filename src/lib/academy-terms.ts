/** Syarat pembatalan per program. Pembayar harus menyetujui; versi yang disetujui disimpan di pendaftaran. Ubah isi = versi baru. */
export interface AcademyTerms { version: string; title: string; lines: string[]; refundPercent: number; refundUntil: string }

export const ACADEMY_TERMS: Record<string, AcademyTerms> = {
  "jfm-2027-2": {
    version: "jfm-2027-2",
    title: "Syarat pembatalan",
    refundPercent: 80,
    refundUntil: "2027-01-25",
    lines: [
      "Batal sampai dengan 25 Januari 2027: uang kembali 80% dari biaya yang dibayar, dipotong 20%.",
      "Batal setelah 25 Januari 2027: uang tidak kembali, tetapi tempat boleh dialihkan ke orang lain yang memenuhi syarat usia.",
      "Jika program dibatalkan oleh JFM: uang kembali penuh.",
      "Latihan berlangsung di area Bantul. Lapangan bisa berpindah dan lokasi diinformasikan sebelum hari latihan lewat nomor WhatsApp yang kamu isi.",
    ],
  },
}

export const termsFor = (version?: string | null): AcademyTerms | null => (version && ACADEMY_TERMS[version]) || null
