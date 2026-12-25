// Perender jersey studio: motif penuh, jahitan, kerah, lipatan kain dan cahaya, di kanvas 2D.
// Hanya untuk peramban. Hasilnya simulasi tampilan, bukan berkas cetak.
import { painterFor } from "./painters/daftar.js"
import { PANEL, CUFF } from "./painters/badan.js"
import { crest as drawCrest, ink, lum, mix, rng } from "./painters/dasar.js"
import type { ArtLayer, ArtShape } from "./spec"

type G = CanvasRenderingContext2D

// Safari sebelum versi 16 belum punya roundRect, padahal beberapa motif memakainya.
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x: number, y: number, w: number, h: number, r?: number | DOMPointInit | Iterable<number | DOMPointInit>) {
    const k = Math.min(typeof r === "number" ? r : 0, Math.abs(w) / 2, Math.abs(h) / 2)
    this.moveTo(x + k, y)
    this.arcTo(x + w, y, x + w, y + h, k)
    this.arcTo(x + w, y + h, x, y + h, k)
    this.arcTo(x, y + h, x, y, k)
    this.arcTo(x, y, x + w, y, k)
    this.closePath()
  }
}

export interface RenderInput {
  design: string | null
  /** Gambar penuh milik pembeli, menggantikan motif koleksi. */
  baseImage?: CanvasImageSource & { width: number; height: number } | null
  colors: string[]
  parts: { collar: string; cuff: string; sleeve: string | null }
  shape: ArtShape
  collar: string
  back?: boolean
  team?: string
  name?: string
  number?: string
  font?: number
  crest?: "initial" | "none"
  logo?: (CanvasImageSource & { width: number; height: number }) | null
  logoPosition?: number
  layers?: ArtLayer[]
  images?: Record<string, CanvasImageSource & { width: number; height: number }>
  /** Kerapatan piksel per satuan bidang 400 x 410. */
  scale?: number
}

export const VIEW = { x: 12, y: 24, w: 376, h: 374 }
export const LAYER_IMAGE_SIZE = 64
export const LAYER_TEXT_SIZE = 24

const TEE = "M155 36L96 56Q84 62 78 74L38 138L86 164L104 126C106 170 114 230 112 280C111 320 108 350 104 368Q200 386 296 368C292 350 289 320 288 280C286 230 294 170 296 126L314 164L362 138L322 74Q316 62 304 56L245 36Q200 30 155 36Z"
const LONG = "M155 36L96 56Q82 62 77 76C54 150 34 240 22 336L62 344C76 270 92 200 105 150C108 190 114 236 112 280C111 320 108 350 104 368Q200 386 296 368C292 350 289 320 288 280C286 236 292 190 295 150C308 200 324 270 338 344L378 336C366 240 346 150 323 76Q318 62 304 56L245 36Q200 30 155 36Z"
const TANK = "M160 34L134 40C134 92 130 126 104 152C104 220 114 280 112 320C111 340 108 355 104 368Q200 386 296 368C292 355 289 340 288 320C286 280 296 220 296 152C270 126 266 92 266 40L240 34Q200 30 160 34Z"
const BODY: Record<ArtShape, string> = { tee: TEE, long: LONG, tank: TANK }
const LONG_SLEEVES = [
  "M96 56Q82 62 77 76C54 150 34 240 22 336L62 344C76 270 92 200 105 150L104 126C112 108 116 84 96 56Z",
  "M304 56Q318 62 323 76C346 150 366 240 378 336L338 344C324 270 308 200 295 150L296 126C288 108 284 84 304 56Z",
]
const LONG_CUFFS = [
  [[21, 340], [61, 348], [65, 328], [24, 320]],
  [[379, 340], [339, 348], [335, 328], [376, 320]],
]
const FONTS = [
  "italic 800 {s}px 'Barlow Condensed', sans-serif",
  "normal 800 {s}px 'Barlow Condensed', sans-serif",
  "bold {s}px Georgia, serif",
  "bold {s}px 'Courier New', monospace",
]
export const artFont = (font: number | undefined, size: number) => (FONTS[font || 0] || FONTS[0]).replace("{s}", String(size))

let fontsReady: Promise<unknown> | null = null
/** Muat huruf cetak sebelum menggambar supaya teks tidak jatuh ke huruf cadangan. */
export function ensureFonts() {
  if (!fontsReady) {
    fontsReady = Promise.all([
      document.fonts.load("italic 800 24px 'Barlow Condensed'"),
      document.fonts.load("normal 800 24px 'Barlow Condensed'"),
      document.fonts.load("700 24px Barlow"),
    ]).then(() => {
      // Pelukis motif memakai nama keluarga pendek "BC".
      const face = new FontFace("BC", "url(/fonts/BarlowCondensed-ExtraBoldItalic.ttf)", { weight: "800", style: "italic" })
      return face.load().then(f => { document.fonts.add(f) })
    }).catch(() => undefined)
  }
  return fontsReady
}

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}
const ctxOf = (c: HTMLCanvasElement, read = false) => c.getContext("2d", { willReadFrequently: read }) as G

/** Blur kotak tiga lintasan; `ctx.filter` tidak tersedia di Safari. */
function blur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius))
  let a = src
  let b = new Float32Array(src.length)
  const span = 2 * r + 1
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w
      let sum = 0
      for (let x = -r; x <= r; x++) sum += a[o + Math.min(w - 1, Math.max(0, x))]
      for (let x = 0; x < w; x++) {
        b[o + x] = sum / span
        sum += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]
      }
    }
    const c = new Float32Array(src.length)
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let y = -r; y <= r; y++) sum += b[Math.min(h - 1, Math.max(0, y)) * w + x]
      for (let y = 0; y < h; y++) {
        c[y * w + x] = sum / span
        sum += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]
      }
    }
    a = c
    b = new Float32Array(src.length)
  }
  return a
}

interface Shade { mult: Uint8ClampedArray; add: Uint8ClampedArray; alpha: Uint8ClampedArray }
const shadeCache = new Map<string, Shade>()

/** Cahaya dan lipatan hanya bergantung pada bentuk, jadi dihitung sekali lalu dipakai ulang. */
function shadeFor(shape: ArtShape, back: boolean, S: number): Shade {
  const key = `${shape}|${back}|${S}`
  const hit = shadeCache.get(key)
  if (hit) return hit
  const w = Math.round(VIEW.w * S)
  const h = Math.round(VIEW.h * S)
  const channel = (paint: (g: G) => void, fill: string) => {
    const g = ctxOf(canvas(w, h), true)
    g.fillStyle = fill
    g.fillRect(0, 0, w, h)
    g.scale(S, S)
    g.translate(-VIEW.x, -VIEW.y)
    paint(g)
    const d = g.getImageData(0, 0, w, h).data
    const out = new Float32Array(w * h)
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255
    return out
  }
  const mask = channel(g => { g.fillStyle = "#fff"; g.fill(new Path2D(BODY[shape])) }, "#000")
  const R = rng(back ? 5 : 3)
  const folds = channel(g => {
    g.lineCap = "round"
    const s = (p: number[], lw: number, light: boolean | number, a: number) => {
      g.beginPath()
      g.moveTo(p[0], p[1])
      g.quadraticCurveTo(p[2], p[3], p[4], p[5])
      g.lineWidth = lw
      g.strokeStyle = light ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`
      g.stroke()
    }
    for (let i = 0; i < 11; i++) {
      const x0 = 118 + i * 16.4 + (R() - 0.5) * 8, y0 = 118 + R() * 30, x1 = 200 + (x0 - 200) * (1.08 + R() * 0.12), y1 = 340 + R() * 22
      s([x0, y0, (x0 + x1) / 2 + (R() - 0.5) * 26, (y0 + y1) / 2, x1, y1], 7 + R() * 9, i % 2, 0.22 + R() * 0.2)
    }
    for (let i = 0; i < 5; i++) {
      s([104, 146 + i * 9, 128 + (R() - 0.5) * 10, 170 + i * 18, 168 + i * 7, 206 + i * 20], 7 + R() * 8, i % 2, 0.5)
      s([296, 146 + i * 9, 272 + (R() - 0.5) * 10, 170 + i * 18, 232 - i * 7, 206 + i * 20], 7 + R() * 8, i % 2, 0.5)
    }
    s([160, 44, 130, 40, 92, 66], 9, 1, 0.5)
    s([240, 44, 270, 40, 308, 66], 9, 1, 0.5)
    for (let i = 0; i < 3; i++) {
      s([52 + i * 8, 118 + i * 14, 62 + i * 8, 126 + i * 14, 76 + i * 9, 118 + i * 14], 7, i % 2, 0.5)
      s([348 - i * 8, 118 + i * 14, 338 - i * 8, 126 + i * 14, 324 - i * 9, 118 + i * 14], 7, i % 2, 0.5)
    }
    for (let i = 0; i < 7; i++) s([100 + i * 30, 358, 108 + i * 30, 364 + (i % 2 ? 4 : -2), 120 + i * 30, 360], 9, i % 2, 0.45)
  }, "#808080")
  const h1 = blur(mask, w, h, 15.3 * S)
  const h2 = blur(mask, w, h, 4.7 * S)
  const fd = blur(folds, w, h, 4.2 * S)
  const n = w * h
  const ht = new Float32Array(n)
  for (let i = 0; i < n; i++) ht[i] = (h1[i] * 0.72 + h2[i] * 0.28) * S * 30 + (fd[i] - 0.502) * 2 * S * 4.2
  const norm = (v: number[]) => { const l = Math.hypot(...v); return v.map(x => x / l) }
  const L = norm([-0.5, -0.6, 0.62])
  const E = norm([L[0], L[1], L[2] + 1])
  const out: Shade = { mult: new Uint8ClampedArray(n), add: new Uint8ClampedArray(n), alpha: new Uint8ClampedArray(n) }
  const k = 3 / S // tekstur kain setara di semua kerapatan
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (mask[i] < 0.003) continue
      const nx = -(ht[i + 1] - ht[i - 1]) * 0.45, ny = -(ht[i + w] - ht[i - w]) * 0.45
      const l = Math.sqrt(nx * nx + ny * ny + 1)
      const diff = Math.max(0, (nx * L[0] + ny * L[1] + L[2]) / l)
      const spec = Math.pow(Math.max(0, (nx * E[0] + ny * E[1] + E[2]) / l), 26) * 0.1
      const ao = 0.7 + 0.3 * Math.min(1, h1[i] * 2.4)
      const tex = 1 + 0.028 * Math.sin(x * 2.2 * k) * Math.sin(y * 2.2 * k + x * 0.01) + 0.012 * Math.sin(x * 0.9 * k + y * 1.3 * k)
      out.mult[i] = (0.5 + 0.68 * diff) * ao * tex * 200
      out.add[i] = spec * 255
      out.alpha[i] = mask[i] * 255
    }
  }
  shadeCache.set(key, out)
  return out
}

export function coverImage(g: G, img: CanvasImageSource & { width: number; height: number }) {
  const s = Math.max(400 / img.width, 410 / img.height)
  g.drawImage(img, 200 - (img.width * s) / 2, 205 - (img.height * s) / 2, img.width * s, img.height * s)
}

function containImage(g: G, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const s = Math.min(w / img.width, h / img.height)
  g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s)
}

function fitFont(g: G, text: string, font: number, size: number, max: number) {
  let s = size
  g.font = artFont(font, s)
  while (s > 8 && g.measureText(text).width > max) { s -= 1; g.font = artFont(font, s) }
  return s
}

const darkestOf = (colors: string[]) => mix([...colors].sort((a, b) => lum(a) - lum(b))[0], "#000000", 0.35)

/** Teks terang atau gelap dipilih dari warna di belakangnya, dengan garis luar supaya selalu terbaca. */
export function drawMark(g: G, input: RenderInput, y: number, plate: boolean) {
  const text = String(input.team || "")
  if (!text) return
  const c = input.colors
  g.save()
  g.textAlign = "center"
  const fs = fitFont(g, text, 0, 25, 150)
  const w = g.measureText(text).width
  if (plate) {
    g.fillStyle = c[0]
    g.fillRect(200 - w / 2 - 9, y - fs + 1, w + 18, fs + 7)
    g.fillStyle = ink(c[0])
    g.fillText(text, 200, y)
  } else {
    const m = g.getTransform()
    const d = g.getImageData(
      Math.round((200 - w / 2) * m.a + m.e), Math.round((y - fs * 0.8) * m.d + m.f),
      Math.max(1, Math.round(w * m.a)), Math.max(1, Math.round(fs * 0.8 * m.d)),
    ).data
    let sum = 0, n = 0
    for (let i = 0; i < d.length; i += 64) { sum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255; n++ }
    const light = sum / Math.max(1, n) < 0.56
    const dark = darkestOf(c)
    g.lineJoin = "round"
    g.lineWidth = 6
    g.strokeStyle = light ? dark : "#ffffff"
    g.strokeText(text, 200, y)
    g.fillStyle = light ? "#ffffff" : dark
    g.fillText(text, 200, y)
  }
  g.restore()
}

/** Logo pembeli, atau lambang huruf awal bila belum ada logo. */
export function drawEmblem(g: G, input: RenderInput, x: number, y: number) {
  if (input.logo) containImage(g, input.logo, x - 3, y - 1, 31, 38)
  else if (input.crest !== "none" && input.team) drawCrest(g, x, y, 1.15, input.team[0].toUpperCase(), input.parts.collar)
}

export function drawBack(g: G, input: RenderInput) {
  const main = ink(input.baseImage ? "#333333" : input.colors[0])
  const edge = lum(main) > 0.5 ? "#101010" : "#ffffff"
  const font = input.font || 0
  g.save()
  g.textAlign = "center"
  g.lineJoin = "round"
  g.strokeStyle = edge
  g.fillStyle = main
  const name = String(input.name || "").toUpperCase()
  if (name) {
    fitFont(g, name, font, 27, 160)
    g.lineWidth = 5
    g.strokeText(name, 200, 110)
    g.fillText(name, 200, 110)
  }
  const number = String(input.number || "")
  if (number) {
    fitFont(g, number, font, 124, 170)
    g.lineWidth = 9
    g.strokeText(number, 200, 222)
    g.fillText(number, 200, 222)
  }
  g.restore()
}

export function drawLayer(g: G, layer: ArtLayer, images: RenderInput["images"]) {
  g.save()
  g.translate(layer.x, layer.y)
  g.rotate((layer.rot * Math.PI) / 180)
  g.scale(layer.scale, layer.scale)
  if (layer.type === "text") {
    g.font = artFont(0, LAYER_TEXT_SIZE)
    g.textAlign = "center"
    g.textBaseline = "middle"
    const color = layer.color || "#ffffff"
    // Garis luar tipis supaya nama sponsor tetap terbaca di atas motif ramai.
    g.lineJoin = "round"
    g.lineWidth = 4
    g.strokeStyle = ink(color)
    g.strokeText(layer.text || "", 0, 0)
    g.fillStyle = color
    g.fillText(layer.text || "", 0, 0)
  } else {
    const img = layer.assetId ? images?.[layer.assetId] : undefined
    const s = LAYER_IMAGE_SIZE
    if (img) containImage(g, img, -s / 2, -s / 2, s, s)
  }
  g.restore()
}

function drawNeck(g: G, input: RenderInput, back: boolean) {
  const tank = input.shape === "tank"
  const polo = input.collar === "Polo" && !tank
  const vee = (input.collar === "V" || polo) && !back && !tank
  const tr = input.parts.collar
  const depth = tank ? (back ? 70 : 112) : back ? 58 : 98
  const inside = mix(input.colors[0], "#000000", 0.62)
  const x0 = tank ? 160 : 155, x1 = tank ? 240 : 245, y = tank ? 34 : 36
  const vy = depth + (polo ? -4 : 8)
  g.beginPath()
  g.moveTo(x0, y)
  g.quadraticCurveTo(200, back ? y - 2 : y - 6, x1, y)
  if (vee) g.lineTo(200, vy)
  else g.quadraticCurveTo(200, depth, x0, y)
  g.closePath()
  const ig = g.createLinearGradient(0, 30, 0, depth)
  ig.addColorStop(0, mix(inside, "#000000", 0.4))
  ig.addColorStop(1, inside)
  g.fillStyle = ig
  g.fill()
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  g.moveTo(x0 + 1, y + 1)
  if (vee) { g.lineTo(200, vy); g.lineTo(x1 - 1, y + 1) } else g.quadraticCurveTo(200, depth + (back ? 0 : 2), x1 - 1, y + 1)
  g.lineWidth = back ? 9 : vee ? 10 : 11
  g.strokeStyle = tr
  g.stroke()
  g.beginPath()
  g.moveTo(x0 + 2, y)
  g.quadraticCurveTo(200, back ? y : y - 4, x1 - 2, y)
  g.lineWidth = 6
  g.strokeStyle = mix(tr, "#000000", 0.28)
  g.stroke()
  if (tank) {
    g.lineWidth = 7
    g.strokeStyle = input.parts.cuff
    g.beginPath()
    g.moveTo(134, 40)
    g.bezierCurveTo(134, 92, 130, 126, 104, 152)
    g.moveTo(266, 40)
    g.bezierCurveTo(266, 92, 270, 126, 296, 152)
    g.stroke()
  }
  if (polo && !back) {
    for (const pts of [
      [[146, 30], [196, 40], [202, 96], [184, 104], [150, 50]],
      [[254, 30], [204, 40], [198, 96], [216, 104], [250, 50]],
    ]) {
      g.beginPath()
      pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
      g.closePath()
      g.fillStyle = mix(tr, "#ffffff", 0.08)
      g.fill()
      g.lineWidth = 1.6
      g.strokeStyle = mix(tr, "#000000", 0.4)
      g.stroke()
    }
    g.fillStyle = mix(tr, "#000000", 0.1)
    g.fillRect(196, 92, 8, 64)
    for (const by of [108, 126, 144]) {
      g.beginPath()
      g.arc(200, by, 2.6, 0, 7)
      g.fillStyle = "#f4f1ea"
      g.fill()
    }
  }
}

/** Gambar jersey ke `target`. Panggil `ensureFonts()` lebih dulu. */
export function renderJersey(target: HTMLCanvasElement, input: RenderInput) {
  const S = input.scale || 2
  const w = Math.round(VIEW.w * S), h = Math.round(VIEW.h * S)
  const back = !!input.back
  const shape = input.shape
  const layer = canvas(w, h)
  const g = ctxOf(layer, true)
  g.scale(S, S)
  g.translate(-VIEW.x, -VIEW.y)
  const painter = input.design ? painterFor(input.design) : null
  const body = new Path2D(BODY[shape])

  g.save()
  g.clip(body)
  g.fillStyle = input.colors[0]
  g.fillRect(0, 0, 400, 410)
  // Pelukis motif memotong lengan lewat PANEL, jadi panelnya mengikuti panjang lengan.
  const saved = { L: PANEL.sleeveL, R: PANEL.sleeveR }
  if (shape === "long") {
    PANEL.sleeveL = new Path2D(LONG_SLEEVES[0])
    PANEL.sleeveR = new Path2D(LONG_SLEEVES[1])
  }
  try {
    g.save()
    if (input.baseImage) coverImage(g, input.baseImage)
    else painter?.paint(g, input.colors)
    g.restore()
    if (input.parts.sleeve && shape !== "tank") {
      g.fillStyle = input.parts.sleeve
      g.fill(PANEL.sleeveL)
      g.fill(PANEL.sleeveR)
    }
  } finally {
    PANEL.sleeveL = saved.L
    PANEL.sleeveR = saved.R
  }
  g.fillStyle = input.parts.cuff
  if (shape !== "tank") {
    for (const q of (shape === "long" ? LONG_CUFFS : CUFF) as number[][][]) {
      g.beginPath()
      q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
      g.closePath()
      g.fill()
    }
  }
  g.beginPath()
  g.moveTo(104, 368)
  g.quadraticCurveTo(200, 386, 296, 368)
  g.lineWidth = 14
  g.strokeStyle = input.parts.cuff
  g.stroke()

  if (back) drawBack(g, input)
  else {
    const pos = input.logoPosition || 0
    const cx = [236, 187, 139][pos] ?? 236
    const polo = input.collar === "Polo" && shape !== "tank"
    const cy = pos === 1 ? (polo ? 160 : 104) : 72 // di polo, lambang tengah turun ke bawah kancing
    drawEmblem(g, input, cx, cy)
    const y = (painter?.py || (polo ? 172 : 130)) + 23
    drawMark(g, input, pos === 1 ? Math.max(y, polo ? 222 : 166) : y, !!painter?.plate)
  }
  for (const l of input.layers || []) if ((l.side === "back") === back) drawLayer(g, l, input.images)
  g.restore()
  drawNeck(g, input, back)

  // Kain: kalikan warna dengan cahaya yang sudah dihitung.
  const shade = shadeFor(shape, back, S)
  const px = g.getImageData(0, 0, w, h)
  const d = px.data
  for (let i = 0; i < shade.alpha.length; i++) {
    const k = i * 4
    if (!shade.alpha[i]) { d[k + 3] = 0; continue }
    const m = shade.mult[i] / 200, a = shade.add[i]
    d[k] = d[k] * m + a
    d[k + 1] = d[k + 1] * m + a
    d[k + 2] = d[k + 2] * m + a
    d[k + 3] = shade.alpha[i]
  }
  g.putImageData(px, 0, 0)
  if (shape !== "tank") drawSeams(g, shape)

  target.width = w
  target.height = h
  const t = ctxOf(target)
  t.clearRect(0, 0, w, h)
  t.drawImage(layer, 0, 0)
}

function drawSeams(g: G, shape: ArtShape) {
  g.lineWidth = 0.9
  g.setLineDash([3.2, 2.2])
  g.strokeStyle = "rgba(0,0,0,.32)"
  const mirrored = (draw: (m: (x: number) => number) => void) => { draw(x => x); draw(x => 400 - x) }
  mirrored(m => {
    g.beginPath()
    g.moveTo(m(155), 36)
    g.lineTo(m(96), 56)
    g.bezierCurveTo(m(116), 84, m(112), 108, m(104), shape === "long" ? 150 : 126)
    g.stroke()
  })
  g.setLineDash([])
}
