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

/** Janji ke pelanggan. Target jam (replyHours) hanya untuk internal, belum dijanjikan ke publik. */
export const REPLY_NOTE = "Kami kabari lewat notifikasi dan email begitu dibalas."

/** Label ramah untuk status booking dan pesanan jersey. */
export const REF_STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu pembayaran", paid: "Dibayar", confirmed: "Terkonfirmasi", ongoing: "Berlangsung",
  completed: "Selesai", cancelled: "Dibatalkan", refunded: "Dikembalikan", quoted: "Penawaran", creating: "Diproses",
  expired: "Kedaluwarsa",
}

const WIB = "Asia/Jakarta"
/** "25 Des, 08.30 WIB" untuk waktu kejadian (stempel waktu server). */
export function fmtWib(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: WIB })
  const time = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: WIB }).replace(":", ".")
  return `${date}, ${time} WIB`
}
/** "Min, 27 Des" untuk tanggal kalender (YYYY-MM-DD), tanpa geser zona waktu. */
export function fmtDay(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  return d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
}
export const fmtClock = (t: string) => t.slice(0, 5).replace(":", ".")

/** Balasan siap pakai untuk tim; dipilih lalu boleh diubah sebelum dikirim. */
export const CANNED_REPLIES: { label: string; text: string }[] = [
  { label: "Menerima dan mengecek", text: "Terima kasih sudah memberi tahu. Kami cek sekarang dan kabari Anda secepatnya." },
  { label: "Pembayaran sudah masuk", text: "Pembayaran Anda sudah kami terima dan booking sudah kami konfirmasi. Mohon maaf atas keterlambatannya." },
  { label: "Minta bukti pembayaran", text: "Boleh kirimkan tangkapan layar bukti pembayaran Anda di sini? Kami cocokkan dengan data kami." },
  { label: "Jadwal pengganti", text: "Mohon maaf jadwal tersebut sudah terisi. Kami carikan jadwal pengganti di hari yang sama atau pengembalian dana penuh, mana yang Anda pilih?" },
  { label: "Maaf barang cacat", text: "Mohon maaf atas barang yang tidak sesuai. Kami sudah teruskan ke mitra produksi untuk perbaikan atau penggantian dan kabari Anda begitu ada kepastian." },
  { label: "Pesanan sedang diproduksi", text: "Pesanan Anda sedang dalam proses produksi. Kami kabari lewat notifikasi begitu siap dikirim." },
  { label: "Sudah beres", text: "Masalah ini sudah kami tangani. Kalau masih ada yang kurang pas, balas pesan ini ya." },
]
