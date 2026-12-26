// Pure look-preview options for Stadione Merch Studio and Home.
// Pants and full sets are display-only on the 3D mannequin ("Lihat harga paket")
// and must never carry numeric prices or enter quote/order payloads.

export type LookBottom = "shorts" | "jogger" | "none"
export type LookOuter = "none" | "hoodie" | "jacket"
export type LookKind = "top_only" | "bottom" | "set"
export type LookOptionId = "top_only" | "shorts" | "long_pants" | "jogger" | "set"

export interface LookOption {
  readonly id: LookOptionId
  readonly label: string
  readonly detail: string
  readonly kind: LookKind
  readonly bottom: LookBottom
  readonly outer: LookOuter
  /** Display label for availability; null for the active top-only view, never numeric. */
  readonly priceLabel: "Lihat harga paket" | null
  readonly previewOnly: boolean
  readonly includedInQuote: false
}

export const COMING_SOON_PRICE_LABEL = "Lihat harga paket" as const
export const WAITLIST_NOTICE = "Celana, setelan, jaket, dan hoodie dipilih di langkah Cek & kirim, lengkap dengan harga paketnya." as const
export const PREVIEW_SALES_CAPTION = "Lihat tampilan lengkap. Harga paket dipilih di langkah Cek & kirim." as const
export const HERO_PREVIEW_CAPTION = "Geser untuk memutar. Lihat tampilan lengkap, harga paket ada di langkah pesan." as const

export const LOOK_OPTIONS: readonly LookOption[] = [
  {
    id: "top_only",
    label: "Atasan saja",
    detail: "Hanya atasan yang dipesan",
    kind: "top_only",
    bottom: "none",
    outer: "none",
    priceLabel: null,
    previewOnly: false,
    includedInQuote: false,
  },
  {
    id: "shorts",
    label: "Celana pendek",
    detail: "Padanan celana pendek",
    kind: "bottom",
    bottom: "shorts",
    outer: "none",
    priceLabel: COMING_SOON_PRICE_LABEL,
    previewOnly: true,
    includedInQuote: false,
  },
  {
    id: "long_pants",
    label: "Celana panjang",
    detail: "Padanan celana panjang",
    kind: "bottom",
    bottom: "jogger",
    outer: "none",
    priceLabel: COMING_SOON_PRICE_LABEL,
    previewOnly: true,
    includedInQuote: false,
  },
  {
    id: "jogger",
    label: "Jogger",
    detail: "Padanan celana jogger",
    kind: "bottom",
    bottom: "jogger",
    outer: "none",
    priceLabel: COMING_SOON_PRICE_LABEL,
    previewOnly: true,
    includedInQuote: false,
  },
  {
    id: "set",
    label: "Setelan",
    detail: "Atasan + celana",
    kind: "set",
    bottom: "shorts",
    outer: "none",
    priceLabel: COMING_SOON_PRICE_LABEL,
    previewOnly: true,
    includedInQuote: false,
  },
] as const

export const COMING_SOON_LOOK_OPTIONS: readonly LookOption[] = LOOK_OPTIONS.filter(
  opt => opt.kind === "bottom" || opt.kind === "set",
)

export const DEFAULT_LOOK_ID: LookOptionId = "shorts"

const NON_WEARABLE_PRODUCTS = new Set(["Topi", "Tote bag"])

export function supportsLookOptions(product: string): boolean {
  return !NON_WEARABLE_PRODUCTS.has(product)
}

export function parseLookOptionId(raw: string | null | undefined): LookOptionId | null {
  if (!raw) return null
  const found = LOOK_OPTIONS.find(opt => opt.id === raw)
  return found ? found.id : null
}

export function getLookOption(id: string | null | undefined): LookOption {
  const found = LOOK_OPTIONS.find(opt => opt.id === id)
  return found ?? LOOK_OPTIONS[1] // default: shorts
}

export function resolveLookOption(id: string | null | undefined, product: string): LookOption {
  if (!supportsLookOptions(product)) return LOOK_OPTIONS[0] // top_only
  return getLookOption(id)
}

export function lookBottomFor(id: LookOptionId, product: string): LookBottom {
  return resolveLookOption(id, product).bottom
}

export function lookIdForBottom(bottom: LookBottom, current: LookOptionId): LookOptionId {
  if (bottom === "none") return "top_only"
  if (bottom === "shorts") return current === "set" ? "set" : "shorts"
  if (bottom === "jogger") return current === "long_pants" ? "long_pants" : "jogger"
  return DEFAULT_LOOK_ID
}

/** Guard helper: returns true if a label accidentally contains any numeric digit. */
export function hasNumericPrice(label: string | null | undefined): boolean {
  return typeof label === "string" && /\d/.test(label)
}

/** Pants and full sets are strictly visual preview items and add Rp 0 to any quote. */
export function quoteExtraIdrForLook(_id: LookOptionId): 0 {
  void _id
  return 0
}

export interface StudioQuotePayload {
  kind: "single"
  designId: string
  designRevision: number
  qty: number
  size: string
  zone: string
  slotId: string
}

/**
 * Builds the /api/merch/quote request body without any look/bottom/set fields.
 * Ensures preview-only pants and sets can never enter pricing or order records.
 */
export function buildStudioQuotePayload(input: {
  designId: string
  designRevision: number
  qty: number
  size: string
  zone: string
  slotId: string
  lookId?: LookOptionId
}): StudioQuotePayload {
  return {
    kind: "single",
    designId: input.designId,
    designRevision: input.designRevision,
    qty: input.qty,
    size: input.size,
    zone: input.zone,
    slotId: input.slotId,
  }
}
