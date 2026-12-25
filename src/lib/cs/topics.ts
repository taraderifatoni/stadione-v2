/** Topik bantuan Stadione: dipilih lewat pilihan (tanpa mengetik), menentukan tujuan, batas balasan, dan apakah masuk "Kendala". */
export type CsScope = "venue" | "merch" | "umum"
export type CsRefType = "booking" | "merch_order"

export interface CsTopic {
  id: string
  scope: CsScope
  label: string
  /** true: dihitung sebagai kendala (tampil di halaman Kendala workspace). */
  problem: boolean
  /** Pesanan yang bisa dikaitkan; null = tidak perlu. */
  ref: CsRefType | null
  /** Target jam balasan pertama. */
  replyHours: number
}

export const CS_TOPICS: CsTopic[] = [
  { id: "booking_bayar", scope: "venue", label: "Pembayaran booking bermasalah", problem: true, ref: "booking", replyHours: 2 },
  { id: "booking_bentrok", scope: "venue", label: "Jam lapangan bentrok", problem: true, ref: "booking", replyHours: 2 },
  { id: "booking_jadwal", scope: "venue", label: "Ubah jadwal booking", problem: false, ref: "booking", replyHours: 8 },
  { id: "booking_batal", scope: "venue", label: "Batalkan booking", problem: false, ref: "booking", replyHours: 8 },
  { id: "venue_komplain", scope: "venue", label: "Keluhan soal venue", problem: true, ref: "booking", replyHours: 8 },
  { id: "member", scope: "venue", label: "Membership atau paket kunjungan", problem: false, ref: null, replyHours: 12 },
  { id: "akademi", scope: "venue", label: "Akademi dan raport anak", problem: false, ref: null, replyHours: 12 },
  { id: "merch_status", scope: "merch", label: "Pesanan jersey sampai mana", problem: false, ref: "merch_order", replyHours: 12 },
  { id: "merch_terlambat", scope: "merch", label: "Pesanan jersey terlambat", problem: true, ref: "merch_order", replyHours: 4 },
  { id: "merch_cacat", scope: "merch", label: "Barang cacat atau tidak sesuai", problem: true, ref: "merch_order", replyHours: 4 },
  { id: "merch_refund", scope: "merch", label: "Pengembalian dana", problem: true, ref: "merch_order", replyHours: 4 },
  { id: "merch_desain", scope: "merch", label: "Tanya desain atau ukuran", problem: false, ref: null, replyHours: 12 },
  { id: "umum_akun", scope: "umum", label: "Akun dan login", problem: false, ref: null, replyHours: 12 },
  { id: "umum_lainnya", scope: "umum", label: "Hal lain", problem: false, ref: null, replyHours: 24 },
]

export const CS_SCOPE_LABEL: Record<CsScope, string> = { venue: "Venue", merch: "Merch", umum: "Umum" }
export const CS_STATUS_LABEL = { open: "Menunggu balasan kami", waiting_customer: "Menunggu Anda", resolved: "Selesai" } as const
export type CsStatus = keyof typeof CS_STATUS_LABEL

export function topicById(id: string): CsTopic | undefined {
  return CS_TOPICS.find((t) => t.id === id)
}

export function firstResponseDue(topic: CsTopic, from = new Date()): Date {
  return new Date(from.getTime() + topic.replyHours * 3_600_000)
}

/** Kalimat janji balasan untuk pelanggan. */
export function replyPromise(hours: number): string {
  return hours <= 2 ? "Biasanya kami balas dalam 2 jam." : hours < 24 ? `Kami usahakan balas dalam ${hours} jam.` : "Kami balas paling lambat 1 hari."
}
