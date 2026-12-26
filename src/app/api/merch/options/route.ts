import { smartMatch } from "@/lib/merch/pricing"
import { PRODUCTS, PALETTES, MOTIF_NAMES, FONTS, SIZES, ZONES, TIERS, PRODUCT_BASE_IDR, estimateUnitIdr } from "@/lib/merch/catalog"
import { RFQ_THRESHOLD_QTY } from "@/lib/merch/catalog"
import { ITEMS, PACKAGES, EXTRA_TYPES, PRICE_TERMS } from "@/lib/merch/price-list"
import { loadPriceTable } from "@/lib/merch/price-table"
import { fail, json } from "@/lib/merch/http"

export const runtime = "nodejs"

const CATALOG_BASE = {
  products: PRODUCTS, palettes: PALETTES, motifs: MOTIF_NAMES, fonts: FONTS,
  sizes: SIZES, zones: ZONES, tiers: TIERS, basePrices: PRODUCT_BASE_IDR, items: ITEMS, packages: PACKAGES, extraTypes: EXTRA_TYPES, terms: PRICE_TERMS
}

/** Public catalog + availability lookup. Prices are only advisory here; /api/merch/quote is authoritative. */
export async function GET(req: Request) {
  const CATALOG = { ...CATALOG_BASE, prices: await loadPriceTable() }
  const u = new URL(req.url)
  const product = u.searchParams.get("product") || ""
  const qtyRaw = Number(u.searchParams.get("qty") || 1)
  const qty = Number.isInteger(qtyRaw) ? Math.min(Math.max(qtyRaw, 1), 10000) : 1
  const zone = u.searchParams.get("zone") || "DIY"
  const neededBy = u.searchParams.get("neededBy") || undefined
  const item = u.searchParams.get("item") || undefined
  const pkg = u.searchParams.get("package") || undefined
  if (!product) return json({ ok: true, catalog: CATALOG })
  if (!(PRODUCTS as readonly string[]).includes(product)) return fail(400, "Produk tidak dikenal")
  if (!(ZONES as readonly string[]).includes(zone)) return fail(400, "Zona pengiriman tidak dikenal")
  const match = await smartMatch({ product, qty, zone, neededBy, item, pkg })
  const options = match.options.map(o => ({
    ...o,
    estimate_unit_idr: estimateUnitIdr({ product, qty }),
    available: !o.unavailable_reason,
  }))
  return json({
    ok: true, catalog: CATALOG,
    options, shipping: match.shipping, rfq: match.rfq, threshold: RFQ_THRESHOLD_QTY,
    recommendation: options.find(o => o.available) || null,
  })
}
