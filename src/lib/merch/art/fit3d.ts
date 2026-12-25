// Aturan murni jersey 3D: potongan apa yang cocok, perangkat apa yang kuat, dan letak panel di lembar pola.
// Tidak menyentuh DOM supaya mudah diuji.
import type { ArtLayer } from "./spec"

/**
 * Pola 3D yang ada baru kaos leher bulat lengan pendek. Potongan lain (V, polo, lengan panjang, singlet)
 * tetap memakai gambar biasa supaya pembeli tidak melihat bentuk yang salah.
 */
export function fits3d(look: { product: string; collar: string; sleeve: string }): boolean {
  return look.product !== "Basket" && look.collar === "Bulat" && look.sleeve === "Pendek"
}

/** `on` dan `off` dipilih pembeli; `slow` dicatat setelah perangkat terukur berat. */
export type View3d = "on" | "off" | "slow" | null
export interface DeviceHints { webgl: boolean; gunzip: boolean; saveData?: boolean; memory?: number; cores?: number }

export const canRun3d = (d: DeviceHints) => d.webgl && d.gunzip
/** Boleh langsung tampil tanpa diminta. Pilihan pembeli selalu menang atas perkiraan. */
export function startIn3d(pref: View3d, d: DeviceHints): boolean {
  if (!canRun3d(d) || pref === "off" || pref === "slow") return false
  if (pref === "on") return true
  return !d.saveData && (d.memory ?? 4) >= 3 && (d.cores ?? 4) >= 4
}

/** Batas satu gambar: 45 ms setara 22 gambar per detik, di bawah itu putaran terasa patah. */
export const SLOW_FRAME_MS = 45
export function isSlow(frames: number[]): boolean {
  if (frames.length < 4) return false
  const s = [...frames].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] > SLOW_FRAME_MS
}

/** Ukuran lembar pola (cm). LAYOUT adalah tempat yang diganti saat pola mitra cetak datang. */
export const SHEET = 114
export const BODY_W = 57
export const BODY_H = 75.5
export const SLEEVE_H = 28
export const LAYOUT = {
  front: { cx: 28.5, y: 1 },
  back: { cx: 85.5, y: 1 },
  sleeves: [{ cx: 21, y: 77, flip: 1 }, { cx: 63, y: 77, flip: -1 }],
  collarY: 103.2,
} as const

/** Satuan bidang desain (400 x 410) per cm kain. */
const KX = 4.1
const KY = 4.5
const KS = 4.2
export type Matrix = [number, number, number, number, number, number]
export type Side = "front" | "back"

/** Bidang desain ke lembar pola, untuk badan. */
export function bodyMatrix(side: Side): Matrix {
  const p = LAYOUT[side]
  return [1 / KX, 0, 0, 1 / KY, p.cx - 200 / KX, p.y - 36 / KY]
}

/** Lengan dibelah dua: separuh depan memakai gambar depan, separuh belakang memakai gambar belakang. */
export function sleeveHalf(index: 0 | 1, half: -1 | 1) {
  const p = LAYOUT.sleeves[index]
  const sx = half * p.flip
  const right = (index === 0) === (half < 0)
  const q = Math.hypot(58, 82)
  const ax = (right ? 58 : -58) / q, ay = 82 / q
  const ix = (right ? -82 : 82) / q, iy = 58 / q
  const px = right ? 304 : 96
  const matrix: Matrix = [
    (sx * ix) / KS, ax / KS, (sx * iy) / KS, ay / KS,
    p.cx - (sx * (ix * px + iy * 56)) / KS, p.y - (ax * px + ay * 56) / KS,
  ]
  return { matrix, right, side: (half < 0 ? "front" : "back") as Side, x: sx < 0 ? p.cx - 21 : p.cx, w: 21 }
}

const invert = ([a, b, c, d, e, f]: Matrix, x: number, y: number) => {
  const det = a * d - b * c
  return { x: (d * (x - e) - c * (y - f)) / det, y: (a * (y - f) - b * (x - e)) / det }
}

/** Titik yang disentuh pada kain (UV) kembali ke bidang desain, atau null bila mengenai kerah. */
export function uvToArt(u: number, v: number): { side: Side; x: number; y: number } | null {
  const X = u * SHEET, Y = (1 - v) * SHEET
  if (Y < BODY_H) {
    const side: Side = X < BODY_W ? "front" : "back"
    return { side, ...invert(bodyMatrix(side), X, Y) }
  }
  if (Y > LAYOUT.collarY || X > 84) return null
  const index = X < 42 ? 0 : 1
  const p = LAYOUT.sleeves[index]
  const h = sleeveHalf(index, (X < p.cx ? -1 : 1) * p.flip as -1 | 1)
  return { side: h.side, ...invert(h.matrix, X, Y) }
}

/** Setengah ukuran lapisan di bidang desain, dipakai untuk sentuhan dan garis pilih. */
export function layerHalf(l: ArtLayer): { w: number; h: number } {
  return l.type === "text"
    ? { w: Math.max(18, (l.text || "").length * 5.6) * l.scale, h: 14 * l.scale }
    : { w: 32 * l.scale, h: 32 * l.scale }
}

/** Lapisan teratas yang tersentuh; `pad` memberi ruang untuk jari. */
export function layerAt(layers: ArtLayer[], side: Side, x: number, y: number, pad = 5): ArtLayer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i]
    if (l.side !== side) continue
    const a = (-l.rot * Math.PI) / 180, dx = x - l.x, dy = y - l.y
    const s = layerHalf(l)
    if (Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= s.w + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= s.h + pad) return l
  }
  return null
}
