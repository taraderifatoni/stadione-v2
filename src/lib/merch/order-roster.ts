// Daftar ukuran untuk pesanan yang diisi sendiri oleh pemesan (tanpa halaman tim).
import { SIZES } from "./catalog.ts"

export interface OrderRosterRow { name: string; number: string; size: string; qty: number }
export const MAX_ORDER_ROSTER_ROWS = 150

export function validateOrderRoster(raw: unknown, qty: number, allowNames = true):
  { ok: true; rows: OrderRosterRow[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || !raw.length) return { ok: false, error: "Isi ukuran pesanan dulu" }
  if (raw.length > MAX_ORDER_ROSTER_ROWS) return { ok: false, error: `Maksimal ${MAX_ORDER_ROSTER_ROWS} baris ukuran` }
  const rows: OrderRosterRow[] = []
  for (const r of raw as any[]) {
    if (!r || typeof r !== "object") return { ok: false, error: "Daftar ukuran tidak valid" }
    const name = String(r.name ?? "").trim().toUpperCase()
    const number = String(r.number ?? "").trim()
    const n = Number(r.qty)
    if (!(SIZES as readonly string[]).includes(r.size)) return { ok: false, error: "Ukuran tidak dikenal" }
    if (!Number.isInteger(n) || n < 1 || n > 10_000) return { ok: false, error: "Jumlah per ukuran tidak valid" }
    if (name.length > 16 || (name && !/^[A-Z0-9 .'-]+$/.test(name))) return { ok: false, error: "Nama pemain 1-16 huruf" }
    if (number && !/^[0-9]{1,3}$/.test(number)) return { ok: false, error: "Nomor pemain 1-3 angka" }
    if (!allowNames && (name || number)) return { ok: false, error: "Produk ini tidak memakai nama dan nomor" }
    rows.push({ name, number, size: r.size, qty: n })
  }
  if (rows.reduce((s, r) => s + r.qty, 0) !== qty) return { ok: false, error: "Jumlah ukuran tidak sama dengan jumlah pesanan" }
  return { ok: true, rows }
}
