/**
 * Daftar harga Stadione (satu harga untuk semua mitra) dan biaya tambahan. Fungsi murni: angka dimuat
 * dari tabel admin (merch_price_rules) dan dikirim ke sini; bila kosong dipakai angka bawaan di bawah.
 * Server satu-satunya yang menghitung; angka dari browser tidak pernah dipercaya.
 */
export const ITEMS = [
  { id: "atasan", label: "Atasan saja" },
  { id: "setelan", label: "Atasan dan celana pendek (satu stel)" },
  { id: "jaket", label: "Jaket (tracktop, parasut, varsity)" },
  { id: "jogger", label: "Celana panjang jogger" },
  { id: "hoodie", label: "Hoodie (jumper atau zipper)" },
] as const
export const PACKAGES = [
  { id: "ekonomis", label: "Ekonomis", fabrics: "Serena, Hyget, parasut tipis" },
  { id: "standar", label: "Standar tim", fabrics: "Benzeman, Brasil, Lotto, fleece PE" },
  { id: "premium", label: "Premium", fabrics: "Milano, Mtiis, Diadora, cotton fleece" },
] as const
export type ItemId = (typeof ITEMS)[number]["id"]
export type PackageId = (typeof PACKAGES)[number]["id"]
export const EXTRA_TYPES = [
  { id: "bordir", label: "Bordir", rule: "extra_bordir" },
  { id: "woven", label: "Label woven", rule: "extra_woven" },
  { id: "patch3d", label: "Patch 3D", rule: "extra_patch3d" },
  { id: "zip_waterproof", label: "Resleting waterproof (jaket dan hoodie)", rule: "extra_zip_waterproof" },
] as const
export type ExtraId = (typeof EXTRA_TYPES)[number]["id"]

/** Markup Stadione di atas harga mitra (persen). Angka bawaan; admin bisa mengubahnya di pengaturan. */
export const DEFAULT_MARKUP_PCT = 15
/** Harga jual dari harga mitra: ditambah markup lalu dibulatkan ke atas ke Rp1.000. */
export const sellFromPartner = (partner: number, markupPct = DEFAULT_MARKUP_PCT) =>
  Math.ceil(Math.round(partner * (100 + markupPct)) / 100 / 1000) * 1000
/** Bagian mitra dari harga jual (dibulatkan ke bawah), dipakai untuk biaya tambahan dan harga hasil nego. */
export const partnerFromSell = (sell: number, markupPct = DEFAULT_MARKUP_PCT) => Math.floor((sell * 100) / (100 + markupPct))
/** Harga mitra tertinggi yang masih muat di bawah harga daftar setelah ditambah markup. */
export function maxPartnerForList(list: number, markupPct = DEFAULT_MARKUP_PCT) {
  let p = partnerFromSell(list, markupPct) + 1
  while (p > 0 && sellFromPartner(p, markupPct) > list) p--
  return p
}

/** Batas minimal dan batas harga normal. Di bawah 12 pcs ada biaya kecil per jersey. */
export const FULL_PRICE_QTY = 12

/** Angka bawaan (dari daftar harga Tara, 26 Des 2026). Kode: base.<item>.<paket> dan aturan tambahan. */
export const DEFAULT_PRICES: Record<string, number> = {
  "base.atasan.ekonomis": 95000, "base.atasan.standar": 115000, "base.atasan.premium": 135000,
  "base.setelan.ekonomis": 135000, "base.setelan.standar": 160000, "base.setelan.premium": 185000,
  "base.jaket.ekonomis": 175000, "base.jaket.standar": 210000, "base.jaket.premium": 245000,
  "base.jogger.ekonomis": 125000, "base.jogger.standar": 145000, "base.jogger.premium": 170000,
  "base.hoodie.ekonomis": 165000, "base.hoodie.standar": 195000, "base.hoodie.premium": 230000,
  small_5_7: 25000, small_8_11: 15000, size_step: 10000, long_sleeve: 15000, collar_variation: 15000,
  extra_bordir: 15000, extra_woven: 10000, extra_patch3d: 25000, extra_zip_waterproof: 30000,
}
export const RULE_LABELS: Record<string, string> = {
  small_5_7: "Tambahan per jersey, pesanan 5 sampai 7 pcs",
  small_8_11: "Tambahan per jersey, pesanan 8 sampai 11 pcs",
  size_step: "Tambahan per kenaikan ukuran mulai 2XL",
  long_sleeve: "Tambahan lengan panjang per jersey",
  collar_variation: "Tambahan kerah polo atau V per jersey",
  extra_bordir: "Bordir per titik per jersey", extra_woven: "Label woven per titik per jersey",
  extra_patch3d: "Patch 3D per titik per jersey", extra_zip_waterproof: "Resleting waterproof per jersey",
}

export type PriceTable = Record<string, number>
const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"]
/** Langkah ukuran di atas XL: 2XL = 1, 3XL = 2, dan seterusnya. Ukuran lain 0. */
export const sizeSteps = (size: string) => Math.max(0, SIZE_ORDER.indexOf(size) - SIZE_ORDER.indexOf("XL"))

export interface PriceInput {
  item: string; pkg: string; qty: number
  /** Ukuran per jersey (panjang = qty), dari daftar pemain atau ukuran tunggal. */
  sizes: string[]
  sleeve?: string; collar?: string
  extras?: { type: string; spots: number }[]
  /** Pesanan susulan tidak kena biaya pesanan kecil. */
  followup?: boolean
  /** Harga yang disepakati mitra untuk produk dan paket ini (bagian mitra per jersey); kosong = pakai daftar harga. */
  partnerUnit?: number | null
  /** Harga jual per jersey hasil nego yang sudah disepakati; menggantikan harga biasa. */
  agreedSellUnit?: number | null
  markupPct?: number
}
export interface PriceLine { key: string; label: string; amount_idr: number }
export interface PriceResult {
  /** Harga jual per jersey (yang dilihat pembeli). */
  unit_idr: number; base_idr: number; lines: PriceLine[]; addons_idr: number
  /** Bagian mitra per jersey, total bagian mitra untuk barang dan tambahan, dan bagian Stadione; jumlahnya sama dengan harga jual. */
  partner_unit_idr: number; partner_goods_idr: number; platform_idr: number; source: "mitra" | "daftar" | "nego"
  error?: string
}

export function priceOrder(i: PriceInput, table: PriceTable = DEFAULT_PRICES): PriceResult {
  const t = (k: string) => (Number.isFinite(table[k]) ? table[k] : DEFAULT_PRICES[k]) as number
  const bad = (error: string): PriceResult => ({ unit_idr: 0, base_idr: 0, lines: [], addons_idr: 0, partner_unit_idr: 0, partner_goods_idr: 0, platform_idr: 0, source: "daftar", error })
  if (!ITEMS.some(x => x.id === i.item)) return bad("Jenis produk tidak dikenal")
  if (!PACKAGES.some(x => x.id === i.pkg)) return bad("Pilih paket bahan")
  if (!Number.isInteger(i.qty) || i.qty < 1) return bad("Jumlah tidak valid")
  const m = i.markupPct ?? DEFAULT_MARKUP_PCT
  const list = t(`base.${i.item}.${i.pkg}`)
  let unit = list, pUnit = partnerFromSell(list, m), source: PriceResult["source"] = "daftar"
  if (i.agreedSellUnit) { unit = i.agreedSellUnit; pUnit = partnerFromSell(unit, m); source = "nego" }
  else if (i.partnerUnit && i.partnerUnit > 0) { unit = sellFromPartner(i.partnerUnit, m); pUnit = i.partnerUnit; source = "mitra" }
  const lines: PriceLine[] = []
  const add = (key: string, label: string, amount: number) => { if (amount > 0) lines.push({ key, label, amount_idr: Math.round(amount) }) }
  if (!i.followup && i.qty < FULL_PRICE_QTY) {
    if (i.qty <= 7) add("small", `Pesanan kecil (5-7 pcs), ${i.qty} x ${t("small_5_7")}`, i.qty * t("small_5_7"))
    else add("small", `Pesanan kecil (8-11 pcs), ${i.qty} x ${t("small_8_11")}`, i.qty * t("small_8_11"))
  }
  const steps = i.sizes.reduce((s, z) => s + sizeSteps(z), 0)
  add("size", "Ukuran besar (2XL ke atas)", steps * t("size_step"))
  if (i.sleeve === "Panjang") add("sleeve", `Lengan panjang, ${i.qty} x ${t("long_sleeve")}`, i.qty * t("long_sleeve"))
  if (i.collar === "V" || i.collar === "Polo") add("collar", `Kerah ${i.collar}, ${i.qty} x ${t("collar_variation")}`, i.qty * t("collar_variation"))
  for (const e of i.extras || []) {
    const def = EXTRA_TYPES.find(x => x.id === e.type)
    if (!def) return bad("Jenis tambahan tidak dikenal")
    if (def.id === "zip_waterproof" && i.item !== "jaket" && i.item !== "hoodie") return bad("Resleting waterproof hanya untuk jaket dan hoodie")
    const spots = def.id === "zip_waterproof" ? 1 : Math.min(Math.max(Math.floor(e.spots) || 0, 0), 5)
    add(`extra_${def.id}`, `${def.label}, ${spots} titik x ${i.qty} pcs`, spots * i.qty * t(def.rule))
  }
  const addons = lines.reduce((s, l) => s + l.amount_idr, 0)
  const partnerGoods = pUnit * i.qty + partnerFromSell(addons, m)
  return { unit_idr: unit, base_idr: unit * i.qty, lines, addons_idr: addons, partner_unit_idr: pUnit, partner_goods_idr: partnerGoods, platform_idr: unit * i.qty + addons - partnerGoods, source }
}

/** Syarat singkat untuk ditampilkan di samping harga. */
export const PRICE_TERMS = [
  "Harga per jersey, sudah termasuk cetak sublimasi full print.",
  "Mulai 12 pcs harga normal. Di bawahnya ada biaya kecil per jersey (5 pcs paling sedikit).",
  "Ukuran 2XL ke atas ada tambahan per kenaikan ukuran.",
  "Lengan panjang dan kerah polo atau V ada tambahan per jersey.",
  "Bordir, label woven, patch 3D, dan resleting waterproof dihitung per titik.",
] as const
