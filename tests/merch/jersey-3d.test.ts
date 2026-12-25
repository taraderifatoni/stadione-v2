import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import zlib from "node:zlib"
import { COLLECTION } from "../../src/lib/merch/art/catalog.ts"
import {
  bodyMatrix, canRun3d, fits3d, isSlow, layerAt, LAYOUT, SHEET, sleeveHalf, startIn3d, uvToArt, type Matrix,
} from "../../src/lib/merch/art/fit3d.ts"
import type { ArtLayer } from "../../src/lib/merch/art/spec.ts"

const strong = { webgl: true, gunzip: true, memory: 8, cores: 8 }
const apply = (m: Matrix, x: number, y: number) => ({ u: (m[0] * x + m[2] * y + m[4]) / SHEET, v: 1 - (m[1] * x + m[3] * y + m[5]) / SHEET })
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} seharusnya ${b}`)

test("3D hanya untuk leher bulat lengan pendek; potongan lain tetap gambar biasa", () => {
  assert.equal(fits3d({ product: "Bola", collar: "Bulat", sleeve: "Pendek" }), true)
  assert.equal(fits3d({ product: "Bola", collar: "V", sleeve: "Pendek" }), false)
  assert.equal(fits3d({ product: "Padel", collar: "Polo", sleeve: "Pendek" }), false)
  assert.equal(fits3d({ product: "Bola", collar: "Bulat", sleeve: "Panjang" }), false)
  assert.equal(fits3d({ product: "Lari", collar: "Bulat", sleeve: "Singlet" }), false)
  assert.equal(fits3d({ product: "Basket", collar: "Bulat", sleeve: "Pendek" }), false)
  assert.equal(COLLECTION.filter(d => fits3d({ product: "Bola", collar: d.collar, sleeve: d.sleeve })).length, 104)
})

test("perangkat tanpa WebGL atau yang lemah memakai gambar biasa", () => {
  assert.equal(startIn3d(null, strong), true)
  assert.equal(startIn3d(null, { webgl: true, gunzip: true }), true) // Safari tidak menyebut memori
  assert.equal(startIn3d(null, { ...strong, webgl: false }), false)
  assert.equal(startIn3d("on", { ...strong, webgl: false }), false)
  assert.equal(canRun3d({ ...strong, gunzip: false }), false)
  assert.equal(startIn3d(null, { ...strong, memory: 2 }), false)
  assert.equal(startIn3d(null, { ...strong, cores: 2 }), false)
  assert.equal(startIn3d(null, { ...strong, saveData: true }), false)
})

test("pilihan pembeli menang atas perkiraan, dan perangkat lambat diingat", () => {
  assert.equal(startIn3d("on", { ...strong, memory: 2 }), true)
  assert.equal(startIn3d("off", strong), false)
  assert.equal(startIn3d("slow", strong), false)
  assert.equal(isSlow([12, 14, 90, 13]), false) // satu gambar tersendat bukan perangkat lambat
  assert.equal(isSlow([60, 70, 55, 80]), true)
  assert.equal(isSlow([200]), false)
})

test("titik yang disentuh di kain kembali ke letak yang sama di desain", () => {
  for (const side of ["front", "back"] as const) {
    const p = apply(bodyMatrix(side), 230, 210)
    const back = uvToArt(p.u, p.v)
    assert.equal(back?.side, side)
    near(back!.x, 230)
    near(back!.y, 210)
  }
  for (const index of [0, 1] as const) for (const half of [-1, 1] as const) {
    const h = sleeveHalf(index, half)
    const x = h.right ? 325 : 75
    const p = apply(h.matrix, x, 115)
    const back = uvToArt(p.u, p.v)
    assert.equal(back?.side, h.side)
    near(back!.x, x)
    near(back!.y, 115)
  }
  assert.equal(uvToArt(0.1, 1 - (LAYOUT.collarY + 1) / SHEET), null)
})

test("lapisan teratas yang tersentuh terpilih, termasuk yang diputar", () => {
  const base = { type: "image", side: "front", x: 200, y: 200, scale: 1, rot: 0 } as const
  const layers: ArtLayer[] = [
    { ...base, id: "a" }, { ...base, id: "b", x: 210 },
    { ...base, id: "c", type: "text", text: "SPONSOR PANJANG", y: 320, rot: 90 },
  ]
  assert.equal(layerAt(layers, "front", 205, 200)?.id, "b")
  assert.equal(layerAt(layers, "front", 166, 200)?.id, "a")
  assert.equal(layerAt(layers, "back", 205, 200), null)
  assert.equal(layerAt(layers, "front", 200, 380)?.id, "c")
  assert.equal(layerAt(layers, "front", 260, 320), null)
})

test("berkas kain lengkap dan tetap ringan", () => {
  const dir = new URL("../../public/merch/3d/", import.meta.url)
  let total = 0
  for (const f of fs.readdirSync(dir)) total += fs.statSync(new URL(f, dir)).size
  assert.ok(total < 700 * 1024, `total ${total}`)
  for (const [file, nv, ni] of [["jersey-v1.bin", 25410, 146484], ["celana-v1.bin", 9787, 54882]] as const) {
    assert.equal(zlib.gunzipSync(fs.readFileSync(new URL(file, dir))).length, nv * 15 + ni * 2)
  }
})
