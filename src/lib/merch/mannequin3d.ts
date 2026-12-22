// Stadione Merch — real 3D kit viewer: a neutral procedural mannequin wearing a jersey and a bottom.
//
// Everything here is generated in code (lofted surfaces, no downloaded model, no real person's likeness),
// so there is no third-party asset or licence to track. The only dependency is three.js (MIT).
// The jersey fabric texture is the same print layout as the 2D Studio preview (drawKit(..., flat)),
// wrapped around the body, so colours, motif, logo, name and number follow the Studio design.
//
// Units are metres, y up, the mannequin faces +z and stands on y = 0 (height about 1.78 m).
import * as THREE from "three"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import { drawKit, type KitSpec } from "./svg"

export type Bottom = "shorts" | "long" | "none"

interface Sec { y: number; rx: number; rz: number }

const TAU = Math.PI * 2
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Smooth a few control sections (ascending y) into `n + 1` evenly progressing sections. */
function resample(secs: Sec[], n: number): Sec[] {
  const sorted = [...secs].sort((p, q) => p.y - q.y)
  const curve = new THREE.CatmullRomCurve3(sorted.map(s => new THREE.Vector3(s.rx, s.y, s.rz)), false, "centripetal")
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = curve.getPoint(i / n)
    return { y: p.y, rx: Math.max(0.0008, p.x), rz: Math.max(0.0008, p.z) }
  })
}

interface LoftOpts {
  radial?: number
  rings?: number
  theta0?: number
  cx?: number
  cz?: number
  /** Wall thickness: adds an inner shell and closes the open ends (cloth); 0 = solid skin. */
  thick?: number
  rimTop?: boolean
  rimBottom?: boolean
  fold?: (y: number, th: number) => number
  /** v = 0 at yLow, v = 1 at yHigh (defaults to the section range). */
  vRange?: [number, number]
}

function fixSeam(normal: THREE.BufferAttribute, rings: number, cols: number, base: number) {
  for (let i = 0; i <= rings; i++) {
    const a = base + i * cols
    const b = a + cols - 1
    const x = normal.getX(a) + normal.getX(b)
    const y = normal.getY(a) + normal.getY(b)
    const z = normal.getZ(a) + normal.getZ(b)
    const l = Math.hypot(x, y, z) || 1
    normal.setXYZ(a, x / l, y / l, z / l)
    normal.setXYZ(b, x / l, y / l, z / l)
  }
}

/** Lofted elliptical tube along y. Returns a geometry with position, normal, uv. */
function loft(control: Sec[], o: LoftOpts = {}): THREE.BufferGeometry {
  const N = o.radial ?? 56
  const R = o.rings ?? 48
  const th0 = o.theta0 ?? -Math.PI / 2
  const cx = o.cx ?? 0
  const cz = o.cz ?? 0
  const t = o.thick ?? 0
  const secs = resample(control, R)
  const yLow = o.vRange?.[0] ?? secs[0].y
  const yHigh = o.vRange?.[1] ?? secs[R].y
  const cols = N + 1
  const shells = t > 0 ? 2 : 1
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const ringPoint = (s: Sec, j: number, inset: number) => {
    const th = th0 + (TAU * j) / N
    const f = o.fold ? o.fold(s.y, th) : 0
    return [cx + Math.max(0.0005, s.rx + f - inset) * Math.sin(th), s.y, cz + Math.max(0.0005, s.rz + f - inset) * Math.cos(th)]
  }
  for (let sh = 0; sh < shells; sh++) {
    for (let i = 0; i <= R; i++) {
      for (let j = 0; j <= N; j++) {
        pos.push(...ringPoint(secs[i], j % N, sh ? t : 0))
        uv.push(j / N, (secs[i].y - yLow) / (yHigh - yLow || 1))
      }
    }
  }
  for (let sh = 0; sh < shells; sh++) {
    const base = sh * (R + 1) * cols
    for (let i = 0; i < R; i++) {
      for (let j = 0; j < N; j++) {
        const a = base + i * cols + j
        const b = a + 1
        const c = a + cols
        const d = c + 1
        if (sh === 0) idx.push(a, b, c, b, d, c)
        else idx.push(a, c, b, b, c, d)
      }
    }
  }
  const body = new THREE.BufferGeometry()
  body.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  body.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  body.setIndex(idx)
  body.computeVertexNormals()
  const nrm = body.getAttribute("normal") as THREE.BufferAttribute
  for (let sh = 0; sh < shells; sh++) fixSeam(nrm, R, cols, sh * (R + 1) * cols)
  const parts: THREE.BufferGeometry[] = [body]

  if (t > 0) {
    const strip = (i: number, up: boolean) => {
      const p: number[] = []
      const q: number[] = []
      const ix: number[] = []
      const norm: number[] = []
      for (let j = 0; j <= N; j++) {
        const outer = ringPoint(secs[i], j % N, 0)
        const inner = ringPoint(secs[i], j % N, t)
        p.push(...outer, ...inner)
        q.push(j / N, (secs[i].y - yLow) / (yHigh - yLow || 1), j / N, (secs[i].y - yLow) / (yHigh - yLow || 1))
        norm.push(0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0)
      }
      for (let j = 0; j < N; j++) {
        const o0 = j * 2
        const i0 = o0 + 1
        const o1 = o0 + 2
        const i1 = o0 + 3
        if (up) ix.push(o0, o1, i0, o1, i1, i0)
        else ix.push(o0, i0, o1, o1, i0, i1)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3))
      g.setAttribute("uv", new THREE.Float32BufferAttribute(q, 2))
      g.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3))
      g.setIndex(ix)
      return g
    }
    if (o.rimTop !== false) parts.push(strip(R, true))
    if (o.rimBottom !== false) parts.push(strip(0, false))
  }
  return parts.length === 1 ? body : (mergeGeometries(parts, false) ?? body)
}

/** Interpolated profile helper (smooth value at height y from control sections). */
function profileAt(control: Sec[], y: number): Sec {
  const s = resample(control, 200)
  let best = s[0]
  for (const p of s) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p
  return best
}

// ---- Mannequin body definition ----------------------------------------------------------------
const TORSO: Sec[] = [
  { y: 0.74, rx: 0.06, rz: 0.05 },
  { y: 0.8, rx: 0.145, rz: 0.092 },
  { y: 0.86, rx: 0.165, rz: 0.1 },
  { y: 0.94, rx: 0.168, rz: 0.1 },
  { y: 1.03, rx: 0.155, rz: 0.092 },
  { y: 1.12, rx: 0.145, rz: 0.088 },
  { y: 1.22, rx: 0.158, rz: 0.098 },
  { y: 1.32, rx: 0.176, rz: 0.11 },
  { y: 1.38, rx: 0.19, rz: 0.104 },
  { y: 1.43, rx: 0.2, rz: 0.098 },
  { y: 1.465, rx: 0.165, rz: 0.086 },
  { y: 1.495, rx: 0.085, rz: 0.07 },
  { y: 1.53, rx: 0.055, rz: 0.055 },
]
const NECK: Sec[] = [
  { y: 1.5, rx: 0.058, rz: 0.058 },
  { y: 1.56, rx: 0.05, rz: 0.052 },
  { y: 1.62, rx: 0.05, rz: 0.054 },
]
const circ = (y: number, r: number): Sec => ({ y, rx: r, rz: r })
const LEG: Sec[] = [
  circ(0.07, 0.001), circ(0.075, 0.03), circ(0.1, 0.034), circ(0.2, 0.043), circ(0.3, 0.054),
  circ(0.38, 0.061), circ(0.47, 0.056), circ(0.54, 0.061), circ(0.66, 0.076), circ(0.78, 0.088), circ(0.9, 0.092),
]
const ARM: Sec[] = [
  circ(-0.575, 0.001), circ(-0.56, 0.03), circ(-0.5, 0.034), circ(-0.4, 0.043), circ(-0.3, 0.045),
  circ(-0.2, 0.051), circ(-0.1, 0.058), circ(-0.03, 0.062), circ(0.02, 0.058),
]
const LEG_X = 0.078
const SHOULDER = { x: 0.192, y: 1.4 }
const ARM_SWING = (11 * Math.PI) / 180

// ---- Fabric texture helpers --------------------------------------------------------------------
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image()
    im.onload = () => res(im)
    im.onerror = () => rej(new Error("kit texture"))
    im.src = src
  })
}

async function toDataUri(src: string): Promise<string | undefined> {
  if (src.startsWith("data:")) return src
  try {
    const r = await fetch(src, { credentials: "same-origin" })
    if (!r.ok) return undefined
    const b = await r.blob()
    return await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(String(fr.result))
      fr.onerror = () => rej(fr.error)
      fr.readAsDataURL(b)
    })
  } catch {
    return undefined
  }
}

async function flatImage(spec: KitSpec, back: boolean, px: number): Promise<HTMLImageElement> {
  const svg = drawKit(spec, back, 0, true).replace('width="400" height="410"', `width="${px}" height="${Math.round((px * 410) / 400)}"`)
  return loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg))
}

const SVG_CROP = { x0: 88, x1: 312, y0: 40, y1: 372 }

async function torsoTexture(spec: KitSpec, low: boolean): Promise<THREE.CanvasTexture> {
  const W = low ? 1024 : 2048
  const H = W / 2
  const px = low ? 800 : 1600
  const scale = px / 400
  const [front, back] = await Promise.all([flatImage(spec, false, px), flatImage(spec, true, px)])
  const cv = document.createElement("canvas")
  cv.width = W
  cv.height = H
  const g = cv.getContext("2d")!
  const sw = (SVG_CROP.x1 - SVG_CROP.x0) * scale
  const sh = (SVG_CROP.y1 - SVG_CROP.y0) * scale
  g.drawImage(front, SVG_CROP.x0 * scale, SVG_CROP.y0 * scale, sw, sh, 0, 0, W / 2, H)
  g.drawImage(back, SVG_CROP.x0 * scale, SVG_CROP.y0 * scale, sw, sh, W / 2, 0, W / 2, H)
  const c = spec.colors?.[2] || "#ffffff"
  g.fillStyle = c
  g.fillRect(0, H - H * 0.012, W, H * 0.012)
  return finishTexture(cv)
}

function finishTexture(cv: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.RepeatWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  return t
}

function sleeveTexture(colors: string[], cuff: number): THREE.CanvasTexture {
  const [a, b, c] = colors
  const cv = document.createElement("canvas")
  cv.width = 128
  cv.height = 256
  const g = cv.getContext("2d")!
  g.fillStyle = a
  g.fillRect(0, 0, 128, 256)
  g.fillStyle = b
  g.fillRect(0, 256 * (1 - cuff - 0.05), 128, 256 * 0.05)
  g.fillStyle = c
  g.fillRect(0, 256 * (1 - cuff), 128, 256 * cuff)
  return finishTexture(cv)
}

function bottomTexture(colors: string[]): THREE.CanvasTexture {
  const [a, b, c] = colors
  const cv = document.createElement("canvas")
  cv.width = 512
  cv.height = 256
  const g = cv.getContext("2d")!
  g.fillStyle = a
  g.fillRect(0, 0, 512, 256)
  // side stripe on the outer seam (u = 0.5, and wrapped at 0 / 1)
  g.fillStyle = c
  g.fillRect(512 * 0.5 - 16, 0, 32, 256)
  g.fillRect(0, 0, 16, 256)
  g.fillRect(512 - 16, 0, 16, 256)
  g.fillStyle = b
  g.fillRect(512 * 0.5 - 24, 0, 6, 256)
  g.fillRect(512 * 0.5 + 18, 0, 6, 256)
  // waistband (v = 1 at the top) and hem line
  g.fillStyle = c
  g.fillRect(0, 0, 512, 10)
  g.fillRect(0, 256 - 14, 512, 14)
  return finishTexture(cv)
}

function weaveBump(): THREE.CanvasTexture {
  const cv = document.createElement("canvas")
  cv.width = 32
  cv.height = 32
  const g = cv.getContext("2d")!
  g.fillStyle = "#808080"
  g.fillRect(0, 0, 32, 32)
  g.fillStyle = "#b0b0b0"
  for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < 32; x += 4) g.fillRect(x, y, 2, 2)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(70, 70)
  return t
}

function contactShadow(): THREE.Mesh {
  const cv = document.createElement("canvas")
  cv.width = cv.height = 128
  const g = cv.getContext("2d")!
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64)
  gr.addColorStop(0, "rgba(0,0,0,.42)")
  gr.addColorStop(0.55, "rgba(0,0,0,.14)")
  gr.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.002
  return m
}

// ---- Garments -----------------------------------------------------------------------------------
const hasSleeves = (s: KitSpec) => !(s.product === "Basket" || (s.product === "Lari" && s.sleeve === "Singlet"))

function jerseyOffset(y: number) {
  return 0.01 + 0.016 * smooth(1.45, 1.2, y) + 0.01 * smooth(1.1, 0.9, y) + 0.014 * smooth(1.38, 1.43, y) * (1 - smooth(1.465, 1.495, y))
}

function buildJersey(spec: KitSpec, tex: THREE.Texture, mats: Mats): THREE.Group {
  const grp = new THREE.Group()
  const tank = !hasSleeves(spec)
  const top = 1.495
  const hem = 0.875
  const ys = [hem, 0.9, 0.96, 1.05, 1.14, 1.23, 1.32, 1.38, 1.43, 1.465, top]
  const secs: Sec[] = ys.map(y => {
    const p = profileAt(TORSO, y)
    const d = jerseyOffset(y)
    const shoulder = tank ? -0.045 * smooth(1.33, 1.45, y) : 0
    return { y, rx: p.rx + d + shoulder, rz: p.rz + d + (y === hem ? 0.006 : 0) }
  })
  const fold = (y: number, th: number) => {
    const a = 0.0032 * smooth(1.25, 0.9, y) + 0.0012
    return a * (Math.sin(th * 5 + y * 17) * 0.6 + Math.sin(th * 9 - y * 26) * 0.4)
  }
  const torso = new THREE.Mesh(
    loft(secs, { thick: 0.004, rings: 40, radial: 72, fold, vRange: [hem, top] }),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0, bumpMap: mats.bump, bumpScale: 0.35 }),
  )
  torso.name = "jersey"
  grp.add(torso)

  const c = spec.colors?.[2] || "#ffffff"
  const collarMat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
  const neckP = secs[secs.length - 1]
  const polo = spec.collar === "Polo"
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, polo ? 0.13 : 0.085, 10, 56), collarMat)
  ring.rotation.x = Math.PI / 2
  ring.scale.set(neckP.rx, neckP.rx, neckP.rz)
  ring.position.set(0, top - 0.001, 0)
  if (!tank) grp.add(ring)

  if (!tank) {
    const long = spec.sleeve === "Panjang" || spec.product === "Hoodie"
    const cuff = long ? 0.04 : 0.13
    const sleeveTex = mats.sleeve(spec.colors || ["#14224d", "#4893ff", "#ffffff"], cuff)
    const end = long ? -0.555 : -0.175
    const arm = (y: number) => profileAt(ARM, y).rx
    const ys2 = long ? [end, -0.45, -0.3, -0.15, -0.05, 0.045] : [end, -0.14, -0.08, -0.02, 0.045]
    const sleeveSecs = ys2.map((y, i) => {
      const flare = !long && i === 0 ? 0.012 : 0
      return circ(y, arm(y) + 0.012 + flare)
    })
    ;[-1, 1].forEach(side => {
      const m = new THREE.Mesh(
        loft(sleeveSecs, { thick: 0.004, radial: 40, rings: long ? 30 : 12, vRange: [end, 0.045] }),
        new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.86, bumpMap: mats.bump, bumpScale: 0.35 }),
      )
      const pivot = new THREE.Group()
      pivot.position.set(side * SHOULDER.x, SHOULDER.y, 0)
      pivot.rotation.z = side * ARM_SWING
      pivot.rotation.x = -0.05
      pivot.add(m)
      grp.add(pivot)
    })
  }
  return grp
}

function buildBottom(spec: KitSpec, kind: Bottom, mats: Mats): THREE.Group {
  const grp = new THREE.Group()
  if (kind === "none") return grp
  const colors = spec.colors?.length === 3 ? spec.colors : ["#14224d", "#4893ff", "#ffffff"]
  const tex = bottomTexture(colors)
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, bumpMap: mats.bump, bumpScale: 0.3 })
  const baggy = spec.product === "Basket"
  const hem = kind === "long" ? 0.085 : baggy ? 0.46 : 0.56
  const waist = 0.985
  // Pelvis block under the jersey hem (closed towards the legs).
  const pel: Sec[] = [
    { y: 0.66, rx: 0.05, rz: 0.04 }, { y: 0.72, rx: 0.12, rz: 0.08 }, { y: 0.8, rx: 0.15, rz: 0.095 },
    ...[0.84, 0.9, 0.95, waist].map(y => {
      const p = profileAt(TORSO, y)
      return { y, rx: p.rx + 0.009, rz: p.rz + 0.009 }
    }),
  ]
  grp.add(new THREE.Mesh(loft(pel, { thick: 0.003, rings: 24, radial: 64, rimBottom: false, vRange: [0.66, waist] }), mat))
  // Legs
  const legSecs: Sec[] = []
  const ys = kind === "long"
    ? [hem, 0.15, 0.3, 0.47, 0.54, 0.66, 0.78, 0.9]
    : [hem, hem + 0.06, 0.66, 0.78, 0.9].filter((y, i, a) => a.indexOf(y) === i)
  ys.forEach(y => {
    const r = profileAt(LEG, y).rx
    const flare = kind === "long" ? 0.012 + 0.008 * smooth(0.3, 0.085, y) : 0.014 + (baggy ? 0.03 : 0.022) * smooth(0.7, hem, y)
    legSecs.push(circ(y, r + flare))
  })
  ;[-1, 1].forEach(side => {
    const m = new THREE.Mesh(
      loft(legSecs, {
        thick: 0.003, radial: 40, rings: kind === "long" ? 32 : 20,
        cx: side * LEG_X, theta0: side > 0 ? -Math.PI / 2 : (-3 * Math.PI) / 2, rimTop: false, vRange: [hem, 0.9],
      }),
      mat,
    )
    grp.add(m)
  })
  return grp
}

function buildMannequin(): THREE.Group {
  const skin = new THREE.MeshStandardMaterial({ color: "#d8d3cc", roughness: 0.5, metalness: 0.02 })
  const g = new THREE.Group()
  g.add(new THREE.Mesh(loft(TORSO, { rings: 50, radial: 56, vRange: [0.74, 1.53] }), skin))
  g.add(new THREE.Mesh(loft(NECK, { rings: 10, radial: 32 }), skin))
  // Head: egg shape, no face.
  const head = new THREE.SphereGeometry(1, 48, 36)
  const hp = head.getAttribute("position")
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i)
    const taper = 1 - 0.2 * smooth(0.1, -1, y)
    const front = hp.getZ(i) > 0 && y < -0.2 ? 0.94 : 1
    hp.setXYZ(i, hp.getX(i) * 0.082 * taper, y * 0.108, hp.getZ(i) * 0.098 * taper * front)
  }
  head.computeVertexNormals()
  const headMesh = new THREE.Mesh(head, skin)
  headMesh.position.set(0, 1.685, 0.006)
  g.add(headMesh)
  ;[-1, 1].forEach(side => {
    g.add(Object.assign(new THREE.Mesh(loft(LEG, { cx: side * LEG_X, rings: 40, radial: 36 }), skin)))
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin)
    foot.scale.set(0.04, 0.036, 0.118)
    foot.position.set(side * LEG_X, 0.036, 0.04)
    g.add(foot)
    const pivot = new THREE.Group()
    pivot.position.set(side * SHOULDER.x, SHOULDER.y, 0)
    pivot.rotation.z = side * ARM_SWING
    pivot.rotation.x = -0.05
    pivot.add(new THREE.Mesh(loft(ARM, { rings: 36, radial: 32 }), skin))
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.066, 24, 18), skin)
    pivot.add(sh)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), skin)
    hand.scale.set(0.03, 0.07, 0.042)
    hand.position.set(0, -0.63, 0)
    pivot.add(hand)
    g.add(pivot)
  })
  // Display plinth.
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.38, 0.03, 64),
    new THREE.MeshStandardMaterial({ color: "#e7e4df", roughness: 0.6 }),
  )
  base.position.y = -0.015
  g.add(base)
  return g
}

interface Mats {
  bump: THREE.Texture
  sleeve: (colors: string[], cuff: number) => THREE.Texture
}

// ---- Public scene -------------------------------------------------------------------------------
export interface KitScene {
  setSpec(spec: KitSpec, bottom: Bottom): Promise<void>
  setAngle(deg: number): void
  getAngle(): number
  render(): void
  resize(): void
  dispose(): void
  canvas: HTMLCanvasElement
}

export async function createKitScene(host: HTMLElement, spec: KitSpec, bottom: Bottom, opts: { lowPower?: boolean } = {}): Promise<KitScene> {
  const lowPower = !!opts.lowPower
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power", preserveDrawingBuffer: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y"
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = env
  scene.environmentIntensity = 0.55
  const key = new THREE.DirectionalLight(0xffffff, 1.7)
  key.position.set(-2.2, 3.4, 3.2)
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.55)
  fill.position.set(3, 1.2, 1.5)
  const rim = new THREE.DirectionalLight(0xffffff, 0.9)
  rim.position.set(0.5, 2.6, -3.5)
  scene.add(key, fill, rim)

  const camera = new THREE.PerspectiveCamera(23, 1, 0.1, 30)
  const stage = new THREE.Group()
  scene.add(stage)
  stage.add(contactShadow())
  const rig = new THREE.Group()
  stage.add(rig)
  rig.add(buildMannequin())

  const bump = weaveBump()
  const mats: Mats = { bump, sleeve: sleeveTexture }
  let wear: THREE.Group | null = null
  const textures: THREE.Texture[] = []

  const disposeWear = () => {
    if (!wear) return
    rig.remove(wear)
    wear.traverse(o => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      const mat = m.material as THREE.MeshStandardMaterial | undefined
      mat?.dispose?.()
    })
    textures.splice(0).forEach(t => t.dispose())
    wear = null
  }

  const setSpec = async (next: KitSpec, b: Bottom) => {
    const logo = next.logo ? await toDataUri(next.logo) : undefined
    const resolved: KitSpec = { ...next, logo }
    const tex = await torsoTexture(resolved, lowPower)
    textures.push(tex)
    disposeWear()
    const grp = new THREE.Group()
    grp.add(buildJersey(resolved, tex, mats))
    grp.add(buildBottom(resolved, b, mats))
    wear = grp
    rig.add(grp)
  }

  const resize = () => {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Keep the whole figure in frame whether the box is tall (phone) or wide (desktop hero).
    const vFov = (camera.fov * Math.PI) / 180
    const needH = 1.95
    const needW = 0.95
    const distH = needH / 2 / Math.tan(vFov / 2)
    const distW = needW / 2 / (Math.tan(vFov / 2) * camera.aspect)
    const dist = Math.max(distH, distW)
    camera.position.set(0, 0.92 + dist * 0.07, dist)
    camera.lookAt(0, 0.9, 0)
    camera.updateProjectionMatrix()
  }
  resize()
  await setSpec(spec, bottom)

  return {
    canvas,
    setSpec,
    setAngle: deg => { rig.rotation.y = (deg * Math.PI) / 180 },
    getAngle: () => (rig.rotation.y * 180) / Math.PI,
    render: () => renderer.render(scene, camera),
    resize,
    dispose: () => {
      disposeWear()
      scene.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach(x => x.dispose())
        else mat?.dispose?.()
      })
      bump.dispose()
      env.dispose()
      pmrem.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
