// Stadione Merch — resolution-independent 2D garment preview (front/back).
// Port of the v1.0 studio artwork. Illustrative preview only: not a cutting pattern,
// colour reference or 3D mesh. The 360° turntable below is an SVG fallback used when
// no vendor-approved UV mesh exists for a category.

import type { ArtSpec } from "./art/spec"

export interface KitSpec {
  product: string
  template: number
  colors: string[]
  logo?: string
  font?: number
  collar?: string
  sleeve?: string
  name?: string
  number?: string
  position?: number
  /** Desain studio baru. Bila terisi, pratinjau digambar oleh ./art/render, bukan motif lama. */
  art?: ArtSpec | null
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";")
const checkColor = (c: string) => /^#[a-fA-F0-9]{6}$/.test(c)
const clean = (c: string) => (checkColor(c) ? c : "#111111")
const isMerchCap = (s: KitSpec) => ["Topi", "Tote bag"].includes(s.product)
const isTank = (s: KitSpec) => s.product === "Basket" || (s.product === "Lari" && s.sleeve === "Singlet")
const luminance = (h: string) =>
  [1, 3, 5].reduce((a, i, j) => a + [0.2126, 0.7152, 0.0722][j] * Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2), 0)
const ink = (h: string) => (luminance(h) > 0.27 ? "#11131b" : "#ffffff")

const FONT_STACKS = ["Arial, sans-serif", "Impact, sans-serif", "Georgia, serif", "monospace"]
let index = 0

/** `flat` = full-bleed print layout (colour + motif + name/number/logo only), used as the 3D fabric texture. */
export function drawKit(s: KitSpec, back = false, angleDeg = 0, flat = false): string {
  const [a, b, c] = (s.colors?.length === 3 ? s.colors : ["#14224d", "#4893ff", "#ffffff"]).map(clean)
  const n = Number(s.template) || 0
  const id = "kt" + ++index + "_"
  const url = (v: string) => "url(#" + id + v + ")"
  const path = (d: string, fill: string, extra = "") => '<path d="' + d + '" fill="' + fill + '" ' + extra + "/>"
  const line = (d: string, color: string, w = 1, opacity = 1) =>
    path(d, "none", 'stroke="' + color + '" stroke-width="' + w + '" opacity="' + opacity + '"')
  const rect = (x: number, y: number, w: number, h: number, fill: string) =>
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>'
  const repeat = (length: number, fn: (i: number) => string) => Array.from({ length }, (_, i) => fn(i)).join("")
  const bag = s.product === "Tote bag"
  const cap = s.product === "Topi"
  const hood = s.product === "Hoodie"
  const long = hood || s.sleeve === "Panjang"
  const vest = isTank(s)
  const sleeves = long ? "L20 342L65 353L102 167" : "L28 153L83 177L102 138"
  const half = vest
    ? "M200 52L153 38L115 49Q128 137 96 146"
    : "M200 52L153 38L88 61Q79 65 73 76" + sleeves
  const body = bag
    ? "M64 122H336L322 378Q200 386 78 378Z"
    : cap
      ? "M43 248Q45 84 200 82Q355 90 357 248Q200 228 43 248Z"
      : half + "Q109 209 96 366Q200 383 304 366Q291 209 298 " +
        (vest ? "146Q272 137 285 49" : " " + (long ? "167L335 353L380 342" : "138L317 177L372 153") + "L327 76Q321 65 312 61") +
        "L247 38Z"
  const mirror = (svg: string) => svg + '<g transform="translate(400 0) scale(-1 1)">' + svg + "</g>"
  const motif = [
    () => path("M-10 262L410 40V137L-10 359Z", b) + line("M0 258L400 46", c, 7),
    () => repeat(5, i => rect(4 + i * 88, 0, 40, 400, b)),
    () => path("M0 0H400V115L200 212L0 115Z", b) + line("M0 125L200 222L400 125", c, 10),
    () => repeat(10, i => rect(0, i * 42, 400, 16, b)),
    () => rect(200, 0, 200, 400, b) + rect(195, 0, 10, 400, c),
    () => repeat(15, i => line("M0 " + (i * 26 - 55) + "l200 105 200 -105", b, i * 1.5)),
    () =>
      path("M66 425L255 183L193 211L357 0H176L64 242L142 225L0 427Z", b) +
      line("M85 410L279 167L217 195L383 0", c, 5),
    () => repeat(7, i => repeat(7, j => ((i + j) % 2 ? rect(i * 60 - 10, j * 60, 60, 60, b) : ""))),
    () => mirror(path("M0 0H137Q210 180 53 415H0Z", b) + line("M143 0Q216 180 59 415", c, 5)),
    () => repeat(24, i => line("M0 " + (i * 20 - 35) + "q92 -84 200 0t200 0", b, 10)),
    () => rect(0, 146, 400, 83, b) + rect(0, 232, 400, 7, c),
    () => repeat(12, i => line("M" + (i * 34 + 13) + " 0v400", b, 3)) + rect(170, 0, 60, 400, b),
    () => path("M0 0H400V175Q200 38 0 175Z", b) + path("M0 418H400V248Q200 385 0 248Z", c),
    () => repeat(15, i => line("M" + (i * 42 - 200) + " 0l245 400", b, i % 3 === 0 ? 17 : 3)),
    () => rect(0, 0, 400, 400, url("fade")),
  ][n % 15]()

  const logoSrc = typeof s.logo === "string" && (s.logo.startsWith("data:image/") || s.logo.startsWith("/api/merch/assets/"))
    ? s.logo : null
  const mark = logoSrc
    ? '<image href="' + esc(logoSrc) + '" x="-20" y="-20" width="40" height="40"/>'
    : path("M-15 -15L0 -19L15 -15V1Q14 12 0 19Q-14 12 -15 1Z", c) +
      path("M-10 2L0 -13H8L-3 2ZM-7 8L5 -7H11L0 8Z", ink(c))
  const label = (txt: string, y: number, size: number) =>
    '<text x="200" y="' + y + '" text-anchor="middle" fill="' + c + '" font-family="' +
    (FONT_STACKS[Number(s.font) || 0] || FONT_STACKS[0]) + '" font-weight="900" font-style="' +
    (Number(s.font) === 1 ? "italic" : "normal") + '" font-size="' + size + '" paint-order="stroke" stroke="' +
    ink(c) + '" stroke-width="' + size / 17 + '" stroke-linejoin="round">' + esc(txt) + "</text>"
  const cuff = vest
    ? line("M118 48Q131 137 96 146", c, 8)
    : line(long ? "M20 329L71 341" : "M27 145L86 171", c, 13) + line("M89 62Q108 78 102 " + (long ? 167 : 138), "#000", 2, 0.22)
  const deco = isMerchCap(s)
    ? ""
    : mirror(cuff) + line("M95 358Q200 376 305 358", "#000", 1, 0.3) + line("M95 360Q200 378 305 360", "#fff", 1, 0.4)
  const neck = path("M146 40Q200 20 254 40Q200 94 146 40", "#16191d")
  const cut = back ? "M151 39Q200 71 249 39" : s.collar === "V" ? "M151 39L200 94L249 39" : "M151 39C165 96 235 96 249 39"
  const top = bag
    ? line("M132 141V91C132 4 268 4 268 91V141", a, 23) + line("M132 141V91C132 4 268 4 268 91V141", c, 3)
    : cap
      ? line("M200 81Q112 135 113 244M200 81Q288 135 287 244", "#000", 1, 0.35) +
        path("M43 247Q200 217 357 247L383 303Q392 344 325 327Q200 294 75 327Q8 344 17 303Z", a) +
        line("M23 294Q17 333 75 318Q200 284 325 318Q383 333 377 294", c, 4)
      : hood
        ? path("M131 44Q136 4 200 15Q264 4 269 44L200 99Z", b) +
          path("M144 41Q200 13 256 41L200 83Z", "#11151b") +
          line("M184 75L180 132M216 75L219 143", c, 3)
        : neck + path(cut + "Z", "#22262d") + line(cut, c, 11) +
          (s.collar === "Polo" && !back ? mirror(path("M150 35L129 81L174 73L200 104L190 77Z", c)) : "")
  const position = ["253 115", "200 123", "147 115"][Number(s.position) || 0] || "253 115"
  const nameStr = String(s.name || "").slice(0, 16).toUpperCase()
  const numStr = String(s.number ?? "").slice(0, 3)
  const art = back && !isMerchCap(s)
    ? flat
      ? label(nameStr, 120, Math.min(24, 150 / (nameStr.length || 1) / 0.68)) +
        label(numStr, 262, numStr.length > 2 ? 80 : 108)
      : label(nameStr, 140, Math.min(25, 273 / (String(s.name || "").length || 1))) +
        label(String(s.number ?? "").slice(0, 3), 267, 99)
    : '<g transform="translate(' +
      (bag ? "200 236) scale(2.5)" : cap ? "200 162) scale(1.8)" : position + ") scale(.87)") + '">' + mark + "</g>" +
      (isMerchCap(s) || Number(s.position) === 2
        ? ""
        : path("M133 115L144 103H151L140 115ZM144 115L155 103H162L151 115Z", c))
  // Turntable fallback: compress horizontally and shift motif/texture around the garment centre.
  const rad = (angleDeg * Math.PI) / 180
  const cx = Math.cos(rad)
  const turntable = angleDeg === 0
    ? ""
    : '<g transform="translate(200 205) scale(' + Math.max(0.18, Math.abs(cx)).toFixed(4) + ' 1) translate(-200 -205)">' +
      motif + art + "</g>" +
      '<rect x="0" y="0" width="400" height="410" fill="#000" opacity="' + (Math.abs(Math.sin(rad)) * 0.22).toFixed(3) + '"/>'
  if (flat) {
    return (
      '<svg viewBox="0 0 400 410" width="400" height="410" xmlns="http://www.w3.org/2000/svg"><defs>' +
      '<linearGradient id="' + id + 'fade" x2="0%" y2="100%"><stop stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs>' +
      rect(0, 0, 400, 410, a) +
      (n >= 15 ? '<g transform="rotate(42 200 205) translate(-100 -103) scale(1.5)">' + motif + "</g>" + line("M0 362L400 158", c, 7) : motif) +
      art + "</svg>"
    )
  }
  return (
    '<svg viewBox="0 0 400 410" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
    esc(s.product) + (back ? " belakang" : " depan") + '"><defs>' +
    '<clipPath id="' + id + 'mask">' + path(body, "#fff") + "</clipPath>" +
    '<linearGradient id="' + id + 'fade" x2="0%" y2="100%"><stop stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'fold">' +
    [0, 0.14, 0.23, 0.255, 0.29, 0.36, 0.52, 0.68, 0.72, 0.75, 0.8, 0.92, 1]
      .map((v, i) => '<stop offset="' + v + '" stop-color="' + (i % 2 ? "white" : "black") + '" stop-opacity="' +
        [0.23, 0.14, 0.36, 0.09, 0.12, 0.07, 0.03, 0.1, 0.16, 0.09, 0.31, 0.19, 0.15][i] + '"/>')
      .join("") +
    "</linearGradient>" +
    '<pattern id="' + id + 'mesh" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".75" opacity=".16"/></pattern></defs>' +
    '<g clip-path="' + url("mask") + '">' + rect(0, 0, 400, 410, a) +
    (n >= 15
      ? angleDeg === 0
        ? '<g transform="rotate(42 200 205) translate(-100 -103) scale(1.5)">' + motif + "</g>" + line("M0 362L400 158", c, 7)
        : ""
      : angleDeg === 0 ? motif : "") +
    deco + (angleDeg === 0 ? art : "") + turntable + rect(0, 0, 400, 410, url("mesh")) + rect(0, 0, 400, 410, url("fold")) +
    (isMerchCap(s) ? "" : mirror(path("M100 137Q158 225 119 366Q145 231 100 137M90 64L48 155L58 159Z", "#000", 'opacity=".095"'))) +
    "</g>" + line(body, "#000", 1, 0.12) + top + "</svg>"
  )
}

export const svgDataUri = (svg: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
