// Gerbang pemesanan desain studio baru. Mati secara bawaan: selama pola cetak dari pembuat belum ada,
// jersey studio baru belum bisa diproduksi, jadi harga terkunci, pesanan, dan pembayarannya ditolak server.
// Desain lama (art = null) tidak pernah melewati gerbang ini.

/** Hanya nilai persis "enabled" yang membuka pemesanan; kosong atau salah tulis berarti tetap tutup. */
export function artOrdersOpen(env: Record<string, string | undefined> = process.env): boolean {
  return env.MERCH_ART_ORDERS === "enabled"
}

export const ART_ORDERS_CLOSED = "Pemesanan untuk desain ini segera dibuka. Desainmu tetap tersimpan dan belum ada yang perlu dibayar."

/** Benar bila spesifikasi berasal dari studio baru dan pemesanannya belum dibuka. */
export function artOrderBlocked(spec: { art?: unknown } | null | undefined, env?: Record<string, string | undefined>): boolean {
  return !!spec?.art && !artOrdersOpen(env)
}
