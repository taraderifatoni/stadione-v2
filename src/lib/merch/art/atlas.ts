// Menggambar desain ke lembar pola jersey 3D. Hanya untuk peramban.
import { painterFor } from "./painters/daftar.js"
import { PANEL } from "./painters/badan.js"
import { BODY_H, BODY_W, bodyMatrix, LAYOUT, layerHalf, SHEET, SLEEVE_H, sleeveHalf, type Matrix, type Side } from "./fit3d"
import { coverImage, drawBack, drawEmblem, drawLayer, drawMark, type RenderInput } from "./render"

type G = CanvasRenderingContext2D
/** Tepi lengan dan kelim, tinggi dalam cm. */
const TRIM = 2.1
/** Nama, nomor, dan lambang tidak ikut melar: 3,9 satuan desain per cm. */
const K = 1 / 3.9
const EMBLEM_X = [7.2, -3.2, -13.6]

export function drawAtlas(canvas: HTMLCanvasElement, input: RenderInput, selected: string | null = null) {
  const g = canvas.getContext("2d") as G
  const S = canvas.width / SHEET
  const cm = (m: Matrix) => g.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * m[4], S * m[5])
  const clip = (x: number, y: number, w: number, h: number) => {
    cm([1, 0, 0, 1, 0, 0])
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
  }
  const painter = input.design ? painterFor(input.design) : null
  const art = () => {
    g.save()
    if (input.baseImage) coverImage(g, input.baseImage)
    else painter?.paint(g, input.colors)
    g.restore()
  }
  const layers = (side: Side, m: Matrix) => {
    // Letak mengikuti kain, sedangkan bentuknya tetap proporsional.
    const k = m[1] === 0 ? [K, 0, 0, K] : m.slice(0, 4)
    for (const l of input.layers || []) {
      if (l.side !== side) continue
      cm([k[0], k[1], k[2], k[3], m[0] * l.x + m[2] * l.y + m[4], m[1] * l.x + m[3] * l.y + m[5]])
      drawLayer(g, { ...l, x: 0, y: 0 }, input.images)
      if (l.id === selected) outline(g, layerHalf(l), l.rot)
    }
  }

  g.save()
  cm([1, 0, 0, 1, 0, 0])
  g.fillStyle = input.colors[0]
  g.fillRect(0, 0, SHEET, SHEET)

  // Pelukis motif memotong lengan lewat PANEL. Di lembar pola, badan tanpa lengan dan lengan terisi penuh.
  const saved = { L: PANEL.sleeveL, R: PANEL.sleeveR }
  const none = new Path2D()
  const all = new Path2D("M-600 -600H1200V1200H-600Z")
  try {
    for (const side of ["front", "back"] as const) {
      const p = LAYOUT[side]
      const m = bodyMatrix(side)
      g.save()
      clip(p.cx - BODY_W / 2, 0, BODY_W, BODY_H)
      cm(m)
      PANEL.sleeveL = PANEL.sleeveR = none
      art()
      cm([1, 0, 0, 1, p.cx, p.y])
      g.fillStyle = input.parts.cuff
      g.beginPath()
      g.moveTo(-28.5, 71.6 - TRIM)
      g.quadraticCurveTo(0, 73.2 - TRIM, 28.5, 71.6 - TRIM)
      g.lineTo(28.5, 76)
      g.lineTo(-28.5, 76)
      g.fill()
      if (side === "back") {
        cm([K, 0, 0, K, p.cx - 200 * K, p.y + 9.5 - 86 * K])
        drawBack(g, input)
      } else {
        const pos = input.logoPosition || 0
        cm([K, 0, 0, K, p.cx + (EMBLEM_X[pos] ?? EMBLEM_X[0]), p.y + 15.2])
        drawEmblem(g, input, 0, 0)
        // Nama tim di bawah lambang, lebih kecil dari gambar datar supaya tidak masuk ke lipatan ketiak dan pinggang.
        const y = Math.max(30, ((painter?.py || 130) + 23 - 36) / 4.5 + 1.5)
        const k = K * (y > 35 ? 0.72 : 0.88)
        cm([k, 0, 0, k, p.cx - 200 * k, p.y + y])
        drawMark(g, input, 0, !!painter?.plate)
      }
      layers(side, m)
      g.restore()
    }

    for (const index of [0, 1] as const) {
      const p = LAYOUT.sleeves[index]
      for (const half of [-1, 1] as const) {
        const h = sleeveHalf(index, half)
        g.save()
        clip(h.x, BODY_H, h.w, SLEEVE_H)
        cm(h.matrix)
        PANEL.sleeveL = h.right ? none : all
        PANEL.sleeveR = h.right ? all : none
        if (input.parts.sleeve) {
          g.fillStyle = input.parts.sleeve
          g.fill(all)
        } else art()
        cm([1, 0, 0, 1, p.cx, p.y])
        g.fillStyle = input.parts.cuff
        g.fillRect(-21, 24.5 - TRIM, 42, 4)
        layers(h.side, h.matrix)
        g.restore()
      }
    }
  } finally {
    PANEL.sleeveL = saved.L
    PANEL.sleeveR = saved.R
  }
  cm([1, 0, 0, 1, 0, 0])
  g.fillStyle = input.parts.collar
  g.fillRect(0, LAYOUT.collarY, 60, 4)
  g.restore()
}

function outline(g: G, s: { w: number; h: number }, rot: number) {
  g.save()
  g.rotate((rot * Math.PI) / 180)
  for (const [color, offset] of [["#ffffff", 0], ["#111111", 6]] as const) {
    g.lineWidth = 1.6
    g.setLineDash([6, 6])
    g.lineDashOffset = offset
    g.strokeStyle = color
    g.strokeRect(-s.w, -s.h, s.w * 2, s.h * 2)
  }
  g.restore()
}
