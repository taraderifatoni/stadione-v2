import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { DEFAULT_PRICES, type PriceTable } from "./price-list"

let cache: { at: number; table: PriceTable; rows: any[] } | null = null

/** Daftar harga dari admin; angka yang belum ada di tabel memakai bawaan. Cache 1 menit. */
export async function loadPriceTable(): Promise<PriceTable> { return (await loadPriceRows()).table }
export async function loadPriceRows() {
  if (cache && Date.now() - cache.at < 60_000) return cache
  const { data } = await createAdminClient().from("merch_price_rules").select("code,label,amount_idr,effective_from,updated_at").order("code")
  const rows = (data || []) as any[]
  const table: PriceTable = { ...DEFAULT_PRICES }
  for (const r of rows) table[String(r.code)] = Number(r.amount_idr)
  cache = { at: Date.now(), table, rows }
  return cache
}
export function clearPriceCache() { cache = null }
