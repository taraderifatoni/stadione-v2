// Spesifikasi jersey studio baru: satu desain koleksi (atau gambar sendiri), warna per bagian, dan lapisan.
// Modul murni: dipakai server (validasi) dan peramban (studio). Desain lama tidak punya `art`.

export const ART_VERSION = 1 as const
export const MAX_LAYERS = 8
export const MAX_LAYER_TEXT = 24
export const MAX_TEAM_TEXT = 18
export const CREST_MODES = ["initial", "none"] as const
export const ART_FONT_LABELS = ["Sporty", "Tegas", "Klasik", "Digital"] as const

/** Kategori yang memakai studio baru. Hoodie, tote bag dan topi tetap memakai studio lama. */
export const ART_PRODUCTS = [
  "Bola", "Futsal", "Padel", "Lari", "Basket", "Sepeda", "Badminton", "Esports", "Kaos",
] as const
export const isArtProduct = (product: string) => (ART_PRODUCTS as readonly string[]).includes(product)

export interface ArtLayer {
  id: string
  type: "text" | "image"
  side: "front" | "back"
  /** Titik tengah lapisan pada bidang 400 x 410. */
  x: number
  y: number
  scale: number
  rot: number
  text?: string
  color?: string
  assetId?: string
}

export interface ArtSpec {
  v: typeof ART_VERSION
  /** Kode koleksi (SB-01 dst.) atau null bila memakai gambar sendiri. */
  design: string | null
  /** Aset gambar penuh milik pembeli. */
  base: string | null
  team: string
  crest: (typeof CREST_MODES)[number]
  parts: { collar: string; cuff: string; sleeve: string | null }
  layers: ArtLayer[]
}

const HEX = /^#[a-fA-F0-9]{6}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TEXT = /^[\p{L}\p{N} .,'&!?#@:/()+-]*$/u
export const isDesignCode = (v: unknown): v is string =>
  typeof v === "string" && /^(SB|PD|LR|ES)-(0[1-9]|[1-4][0-9]|50)$/.test(v)

const num = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d
const onlyKeys = (o: object, keys: readonly string[]) => Object.keys(o).every(k => keys.includes(k))

export type ArtResult = { ok: true; value: ArtSpec } | { ok: false; error: string }
const bad = (error: string): ArtResult => ({ ok: false, error })

export function validateArt(raw: unknown): ArtResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("Desain tidak valid")
  const a = raw as Record<string, any>
  if (!onlyKeys(a, ["v", "design", "base", "team", "crest", "parts", "layers"])) return bad("Isi desain tidak dikenal")
  if (a.v !== ART_VERSION) return bad("Versi desain tidak dikenal")
  const design = a.design ?? null
  const base = a.base ?? null
  if (design !== null && !isDesignCode(design)) return bad("Desain di luar koleksi")
  if (base !== null && !(typeof base === "string" && UUID.test(base))) return bad("Gambar desain tidak valid")
  if (!design && !base) return bad("Pilih desain dulu")
  const team = String(a.team ?? "").trim()
  if (team.length > MAX_TEAM_TEXT || !TEXT.test(team)) return bad(`Nama tim maksimal ${MAX_TEAM_TEXT} huruf`)
  if (!CREST_MODES.includes(a.crest)) return bad("Pilihan lambang tidak valid")
  const p = a.parts
  if (!p || typeof p !== "object" || !onlyKeys(p, ["collar", "cuff", "sleeve"])) return bad("Warna bagian tidak valid")
  if (!HEX.test(p.collar) || !HEX.test(p.cuff) || (p.sleeve != null && !HEX.test(p.sleeve))) return bad("Warna bagian tidak valid")
  if (!Array.isArray(a.layers) || a.layers.length > MAX_LAYERS) return bad(`Maksimal ${MAX_LAYERS} tambahan logo dan teks`)
  const ids = new Set<string>()
  const layers: ArtLayer[] = []
  for (const l of a.layers as any[]) {
    if (!l || typeof l !== "object" || !onlyKeys(l, ["id", "type", "side", "x", "y", "scale", "rot", "text", "color", "assetId"])) return bad("Tambahan desain tidak valid")
    if (typeof l.id !== "string" || !/^[a-z0-9]{1,16}$/i.test(l.id) || ids.has(l.id)) return bad("Tambahan desain tidak valid")
    ids.add(l.id)
    if (l.side !== "front" && l.side !== "back") return bad("Sisi jersey tidak valid")
    if (!num(l.x, 0, 400) || !num(l.y, 0, 410) || !num(l.scale, 0.2, 5) || !num(l.rot, -180, 180)) return bad("Posisi tambahan tidak valid")
    const out: ArtLayer = { id: l.id, type: l.type, side: l.side, x: round(l.x), y: round(l.y), scale: round(l.scale, 2), rot: round(l.rot) }
    if (l.type === "text") {
      const text = String(l.text ?? "").trim()
      if (!text || text.length > MAX_LAYER_TEXT || !TEXT.test(text)) return bad(`Teks 1-${MAX_LAYER_TEXT} huruf`)
      if (!HEX.test(l.color)) return bad("Warna teks tidak valid")
      out.text = text
      out.color = String(l.color).toLowerCase()
    } else if (l.type === "image") {
      if (typeof l.assetId !== "string" || !UUID.test(l.assetId)) return bad("Logo tambahan tidak valid")
      out.assetId = l.assetId.toLowerCase()
    } else return bad("Tambahan desain tidak valid")
    layers.push(out)
  }
  return {
    ok: true,
    value: {
      v: ART_VERSION, design, base: base ? String(base).toLowerCase() : null, team, crest: a.crest,
      parts: { collar: p.collar.toLowerCase(), cuff: p.cuff.toLowerCase(), sleeve: p.sleeve ? String(p.sleeve).toLowerCase() : null },
      layers,
    },
  }
}

/** Semua aset pribadi yang dipakai desain; server memeriksa pemiliknya satu per satu. */
export function artAssetIds(art: ArtSpec): string[] {
  return [...new Set([art.base, ...art.layers.map(l => l.assetId)].filter((v): v is string => !!v))]
}

export type ArtShape = "tee" | "long" | "tank"
export function artShape(product: string, sleeve: string): ArtShape {
  if (product === "Basket" || sleeve === "Singlet") return "tank"
  return sleeve === "Panjang" ? "long" : "tee"
}
