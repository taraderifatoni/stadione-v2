// Keadaan studio baru dan perubahan murninya. Tidak menyentuh DOM supaya mudah diuji.
import { collarVisible, sleeveOptions, STANDARD_SIZES } from "../catalog.ts"
import type { OrderRosterRow } from "../order-roster"
import { COLLECTION, designByCode, productForBranch, type CollectionDesign } from "./catalog.ts"
import { ART_VERSION, isArtProduct, MAX_LAYERS, type ArtLayer, type ArtSpec } from "./spec.ts"

export type RosterMode = "sizes" | "names" | "invite"
export interface Player { name: string; number: string; size: string }
export interface StudioState {
  designName: string
  product: string
  collar: string
  sleeve: string
  colors: [string, string, string]
  font: number
  name: string
  number: string
  position: number
  logoId: string | null
  art: ArtSpec
  mode: RosterMode
  sizes: Record<string, number>
  players: Player[]
  inviteQty: number
  province: string
  city: string
  /** Tanggal pertandingan atau turnamen (YYYY-MM-DD), opsional. */
  neededBy?: string
  /** Paket bahan (ekonomis, standar, premium), jenis produk, dan tambahan per titik. */
  pkg?: string
  /** Ambil sendiri di tempat mitra: tanpa ongkir. */
  pickup?: boolean
  item?: string
  extras?: Record<string, number>
}
export type StudioStep = "desain" | "ukuran" | "kirim"
export const STUDIO_STEPS: ReadonlyArray<{ id: StudioStep; label: string }> = [
  { id: "desain", label: "Desain" }, { id: "ukuran", label: "Daftar tim" }, { id: "kirim", label: "Cek & kirim" },
]

export const DEFAULT_DESIGN = "SB-06"

function garmentFor(product: string, d: CollectionDesign) {
  const sleeves = sleeveOptions(product)
  return {
    collar: collarVisible(product) ? d.collar : "Bulat",
    sleeve: sleeves.includes(d.sleeve) ? d.sleeve : sleeves[0],
  }
}

export function initialState(input: { design?: string | null; product?: string | null } = {}): StudioState {
  const d = designByCode(input.design) || designByCode(DEFAULT_DESIGN) || COLLECTION[0]
  const product = input.product && isArtProduct(input.product) ? input.product : productForBranch(d.branch)
  return {
    designName: d.name,
    product,
    ...garmentFor(product, d),
    colors: [...d.colors],
    font: 0,
    name: "",
    number: "",
    position: 0,
    logoId: null,
    art: {
      v: ART_VERSION, design: d.code, base: null, team: "", crest: "initial",
      parts: { collar: d.trim, cuff: d.trim, sleeve: null }, layers: [],
    },
    mode: "sizes",
    sizes: { L: 1 },
    players: [{ name: "", number: "", size: "L" }],
    inviteQty: 12,
    province: "",
    city: "",
  }
}

/** Ganti desain: warna dan potongan mengikuti desain, sedangkan nama, logo dan teks tetap. */
export function applyDesign(s: StudioState, code: string): StudioState {
  const d = designByCode(code)
  if (!d) return s
  const auto = !s.designName || COLLECTION.some(x => x.name === s.designName)
  return {
    ...s,
    designName: auto ? d.name : s.designName,
    ...garmentFor(s.product, d),
    colors: [...d.colors],
    art: { ...s.art, design: d.code, base: null, parts: { collar: d.trim, cuff: d.trim, sleeve: null } },
  }
}

export function applyProduct(s: StudioState, product: string): StudioState {
  const sleeves = sleeveOptions(product)
  return {
    ...s, product,
    collar: collarVisible(product) ? s.collar : "Bulat",
    sleeve: sleeves.includes(s.sleeve) ? s.sleeve : sleeves[0],
  }
}

export function applyPalette(s: StudioState, colors: readonly [string, string, string]): StudioState {
  return { ...s, colors: [...colors], art: { ...s.art, parts: { collar: colors[2], cuff: colors[2], sleeve: null } } }
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  return 0.2126 * r ** 2.2 + 0.7152 * g ** 2.2 + 0.0722 * b ** 2.2
}
export const contrastText = (hex: string) => (luminance(hex) > 0.27 ? "#111111" : "#ffffff")

function newLayerId(layers: ArtLayer[]) {
  let n = layers.length + 1
  while (layers.some(l => l.id === `l${n}`)) n++
  return `l${n}`
}

export function addLayer(s: StudioState, layer: Partial<ArtLayer> & { type: ArtLayer["type"]; side: ArtLayer["side"] }): { state: StudioState; id: string | null } {
  if (s.art.layers.length >= MAX_LAYERS) return { state: s, id: null }
  const id = newLayerId(s.art.layers)
  // Tambahan baru sedikit bergeser supaya tidak menumpuk persis di atas yang lama.
  const same = s.art.layers.filter(l => l.side === layer.side).length
  const next: ArtLayer = { x: 200, y: Math.min(330, 220 + same * 26), scale: 1, rot: 0, ...layer, id }
  return { state: { ...s, art: { ...s.art, layers: [...s.art.layers, next] } }, id }
}

export function patchLayer(s: StudioState, id: string, patch: Partial<ArtLayer>): StudioState {
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
  return {
    ...s,
    art: {
      ...s.art,
      layers: s.art.layers.map(l => {
        if (l.id !== id) return l
        const n = { ...l, ...patch }
        return { ...n, x: clamp(n.x, 40, 360), y: clamp(n.y, 40, 372), scale: clamp(n.scale, 0.3, 4), rot: clamp(n.rot, -180, 180) }
      }),
    },
  }
}

export function removeLayer(s: StudioState, id: string): StudioState {
  return { ...s, art: { ...s.art, layers: s.art.layers.filter(l => l.id !== id) } }
}

/** Naikkan lapisan satu tingkat ke depan (+1) atau ke belakang (-1). */
export function moveLayer(s: StudioState, id: string, dir: 1 | -1): StudioState {
  const layers = [...s.art.layers]
  const i = layers.findIndex(l => l.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= layers.length) return s
  ;[layers[i], layers[j]] = [layers[j], layers[i]]
  return { ...s, art: { ...s.art, layers } }
}

/** Isian ukuran dan tujuan yang disimpan saat minta dikabari, dibuka lagi bersama desainnya. */
export interface SavedOrderFields { roster?: OrderRosterRow[] | null; province_code?: string | null; city?: string | null }

export function withSavedOrder(s: StudioState, saved: SavedOrderFields | null | undefined): StudioState {
  if (!saved) return s
  const next = { ...s, province: saved.city ? saved.province_code || "" : "", city: saved.province_code ? saved.city || "" : "" }
  const rows = saved.roster || []
  if (!rows.length) return next
  if (rows.some(r => r.name || r.number)) {
    return { ...next, mode: "names", players: rows.flatMap(r => Array.from({ length: r.qty }, () => ({ name: r.name, number: r.number, size: r.size }))) }
  }
  const sizes: Record<string, number> = {}
  for (const r of rows) sizes[r.size] = (sizes[r.size] || 0) + r.qty
  return { ...next, mode: "sizes", sizes }
}

export function studioRoster(s: StudioState): OrderRosterRow[] {
  if (s.mode === "names") {
    return s.players.map(p => ({ name: p.name.trim().toUpperCase(), number: p.number.trim(), size: p.size, qty: 1 }))
  }
  if (s.mode === "sizes") {
    return STANDARD_SIZES.filter(z => (s.sizes[z] || 0) > 0).map(z => ({ name: "", number: "", size: z, qty: s.sizes[z] }))
  }
  return []
}
export function studioQty(s: StudioState): number {
  return s.mode === "invite" ? s.inviteQty : studioRoster(s).reduce((n, r) => n + r.qty, 0)
}

/** Nama dan nomor contoh hanya ikut tersimpan bila memang dipesan per pemain. */
export function savedNameNumber(s: StudioState) {
  if (s.mode !== "names") return { name: "", number: "" }
  const p = s.players[0]
  return { name: p?.name.trim().toUpperCase() || "", number: p?.number.trim() || "" }
}

export function designPayload(s: StudioState, id: string | null) {
  return {
    id: id || undefined,
    name: s.designName,
    logoAssetId: s.logoId,
    input: {
      product: s.product, template: 0, colors: s.colors, font: s.font, collar: s.collar, sleeve: s.sleeve,
      ...savedNameNumber(s), position: s.position,
    },
    art: s.art,
  }
}

/** Ganti id gambar lokal dengan id aset setelah diunggah. */
export function replaceAssetIds(s: StudioState, map: Record<string, string>): StudioState {
  const swap = (id: string | null | undefined) => (id && map[id]) || id || null
  return {
    ...s,
    logoId: swap(s.logoId),
    art: {
      ...s.art,
      base: swap(s.art.base),
      layers: s.art.layers.map(l => (l.assetId ? { ...l, assetId: swap(l.assetId) as string } : l)),
    },
  }
}

export function stateFromDesign(d: any): StudioState {
  const base = initialState({ design: d.art?.design, product: d.product })
  return {
    ...base,
    designName: d.name || base.designName,
    product: d.product, collar: d.collar || "Bulat", sleeve: d.sleeve || "Pendek",
    colors: d.colors, font: Number(d.font) || 0,
    name: d.name_text || "", number: d.number_text || "", position: Number(d.position) || 0,
    logoId: d.logo_asset_id || null, art: d.art,
    ...(d.name_text || d.number_text
      ? { mode: "names" as const, players: [{ name: d.name_text || "", number: d.number_text || "", size: "L" }] } : {}),
  }
}
