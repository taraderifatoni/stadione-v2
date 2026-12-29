/** Syarat pembatalan per program. Pembayar harus menyetujui; versi yang disetujui disimpan di pendaftaran. Ubah isi = versi baru. */
export interface AcademyTerms { version: string; title: string; lines: string[]; refundPercent: number; refundUntil: string }

export const ACADEMY_TERMS: Record<string, AcademyTerms> = {
  "jfm-2027-1": {
    version: "jfm-2027-1",
    title: "Syarat pembatalan",
    refundPercent: 80,
    refundUntil: "2027-01-25",
    lines: [
      "Batal sampai dengan 25 Januari 2027: uang kembali 80% (Rp1.600.000 dari Rp2.000.000), dipotong 20% biaya administrasi.",
      "Batal setelah 25 Januari 2027: uang tidak kembali, tetapi tempat boleh dialihkan ke orang lain yang memenuhi syarat usia.",
      "Jika program dibatalkan oleh JFM: uang kembali penuh.",
      "Latihan berlangsung di area Bantul. Lapangan bisa berpindah dan lokasi diinformasikan sebelum hari latihan lewat nomor WhatsApp yang kamu isi.",
    ],
  },
}

export const termsFor = (version?: string | null): AcademyTerms | null => (version && ACADEMY_TERMS[version]) || null
