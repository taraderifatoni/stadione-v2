// Stadione Merch catalog — 12 categories, 30 motifs from 15 base patterns + 15
// transformed variants, 10 palettes. Values mirror the v1.0 package (illustrative).
export const PRODUCTS = [
  "Bola", "Futsal", "Padel", "Lari", "Basket", "Sepeda",
  "Badminton", "Esports", "Kaos", "Hoodie", "Tote bag", "Topi",
] as const
export type Product = (typeof PRODUCTS)[number]

/** Categories whose garment has no name/number panel (kontrakan bebas nama). */
export const NAME_NUMBER_EXCLUDED: readonly Product[] = ["Tote bag", "Topi"]
export const supportsNameNumber = (product: string) => !NAME_NUMBER_EXCLUDED.includes(product as Product)

export const MOTIF_NAMES = [
  "Orbit", "Sprint", "Terra", "Pulse", "Atlas", "Vector", "Riot", "Halo", "Aero", "Flux",
  "Horizon", "Vortex", "Vista", "Sonic", "Apex", "Nova", "Echo", "Strata", "Coast", "Axis",
  "Dune", "Bolt", "Comet", "Ridge", "Zenith", "Shift", "Loop", "Lynx", "Surge", "Summit",
] as const

export const PALETTES = [
  ["#14224d", "#4893ff", "#ffffff"], ["#092e28", "#28a87a", "#f2d174"], ["#740a2a", "#ff4344", "#fff6e3"],
  ["#17191e", "#373c4a", "#ccfa37"], ["#ffe7de", "#ff8453", "#221842"], ["#cbe7ff", "#ffffff", "#143571"],
  ["#6b2edb", "#32196e", "#f6fa92"], ["#f9c931", "#ff8c00", "#141718"], ["#0d3b2e", "#3ddc97", "#f4f7f2"],
  ["#2b1a0e", "#c9743b", "#f7ecdc"],
] as const

/** Same palettes with alpha carried by the catalog page (hex only, no alpha). */
export const PRODUCT_BASE_IDR: Record<Product, number> = {
  Bola: 89_000, Futsal: 84_000, Padel: 102_000, Lari: 79_000, Basket: 87_000, Sepeda: 135_000,
  Badminton: 90_000, Esports: 95_000, Kaos: 65_000, Hoodie: 159_000, "Tote bag": 39_000, Topi: 49_000,
}

export const TIERS = [
  { key: "Essential", label: "Standar komunitas", addIdr: 0 },
  { key: "Performance", label: "Ringan dan cepat kering", addIdr: 22_000 },
  { key: "Elite", label: "Finishing premium", addIdr: 49_000 },
] as const

export const SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "Satu ukuran"] as const
export const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"] as const
export const FONTS = ["Arial, sans-serif", "Impact, sans-serif", "Georgia, serif", "monospace"] as const
export const DEFAULT_COLLARS = ["Bulat", "V", "Polo"] as const
export const POSITIONS = ["Dada kiri", "Tengah", "Dada kanan"] as const

export const SLEEVE_OPTIONS: Record<string, readonly string[]> = {
  Lari: ["Pendek", "Panjang", "Singlet"],
  default: ["Pendek", "Panjang"],
}
export const sleeveOptions = (product: string) => SLEEVE_OPTIONS[product] || SLEEVE_OPTIONS.default
export const collarVisible = (product: string) => product !== "Hoodie" && product !== "Basket"

/** Quantity discount ladder matching the studio estimate (percent off unit price). */
export const QTY_DISCOUNT_PCT: Array<[number, number]> = [[50, 12], [24, 8], [12, 5], [1, 0]]
export const discountPctFor = (qty: number) => QTY_DISCOUNT_PCT.find(([min]) => qty >= min)?.[1] ?? 0

/** Unit estimate shown before a vendor rate is attached (server recomputes authoritative price). */
export function estimateUnitIdr(input: { product: string; tier?: number; sleeve?: string; qty?: number }) {
  const base = PRODUCT_BASE_IDR[input.product as Product] ?? 95_000
  const tierAdd = [0, 22_000, 49_000][input.tier ?? 0] ?? 0
  const sleeveAdd = input.sleeve === "Panjang" && !NAME_NUMBER_EXCLUDED.includes(input.product as Product) ? 12_000 : 0
  const pct = discountPctFor(Math.max(1, input.qty ?? 1))
  return Math.round((base + tierAdd + sleeveAdd) * (1 - pct / 100))
}

export const ZONES = [
  "DIY", "Jateng", "Jabodetabek", "Jawa", "Bali", "Sumatera", "Kalimantan", "Sulawesi", "MalukuPapua",
] as const
export type Zone = (typeof ZONES)[number]

export const LOW_STOCK_THRESHOLD = 6
export const RFQ_THRESHOLD_QTY = 100
export const MAX_LOGO_BYTES = 5 * 1024 * 1024
export const ALLOWED_LOGO_MIME = ["image/png", "image/jpeg", "image/webp"] as const
export const MAX_TEAM_QTY = 10_000
export const MAX_MEMBER_QTY = 5
export const INVITE_TTL_HOURS = 72

/** Palette/motif validity used on both client and server boundaries. */
export const HEX = /^#[a-fA-F0-9]{6}$/
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v)
