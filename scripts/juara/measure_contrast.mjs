#!/usr/bin/env node
// W03 WCAG contrast ratios for tokens actually used in juara.css.
import fs from "node:fs"

function lum(hex) {
  const c = hex.replace("#", "")
  const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}
const pairs = [
  ["text on canvas", "#172033", "#F3F5F8", 4.5],
  ["text on panel", "#172033", "#FFFFFF", 4.5],
  ["muted on canvas", "#5A6578", "#F3F5F8", 4.5],
  ["action label on cobalt", "#FFFFFF", "#3859D6", 4.5],
  ["selected row text", "#172033", "#EEF2FF", 4.5],
  ["focus ring on canvas", "#3859D6", "#F3F5F8", 3.0],
  ["error text on error bg", "#B4232A", "#FEF2F2", 4.5],
  ["nav text on navy sidebar", "#E8EEF6", "#101827", 4.5],
  ["badge text on badge bg", "#405267", "#EEF2FF", 4.5],
  ["border on canvas", "#DDE3EC", "#F3F5F8", 1.0],
  ["banner text on navy", "#F3F5F8", "#101827", 4.5],
]
let out = "pair,foreground,background,ratio,min,pass\n"
let allPass = true
for (const [name, fg, bg, min] of pairs) {
  const r = ratio(fg, bg)
  const pass = r >= min
  allPass = allPass && pass
  out += `${name},${fg},${bg},${r.toFixed(2)},${min},${pass}\n`
}
fs.writeFileSync(new URL("../../docs/juara/screenshots/w03-corrections/contrast.csv", import.meta.url), out)
console.log(out.trim())
process.exit(allPass ? 0 : 1)
