import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import { COLLECTION, designByCode, filterCollection } from "../../src/lib/merch/art/catalog.ts"
import { artAssetIds, artShape, isDesignCode, MAX_LAYERS, validateArt } from "../../src/lib/merch/art/spec.ts"
import * as st from "../../src/lib/merch/art/studio-state.ts"
import { artOrderBlocked, artOrdersOpen } from "../../src/lib/merch/art-orders.ts"
import { validateOrderRoster } from "../../src/lib/merch/order-roster.ts"
import { parseDestination, zoneForDestination } from "../../src/lib/merch/shipping-zone.ts"
import { PROVINCES, REGENCIES } from "../../src/lib/indonesia-regions.ts"

const A = "5b1f0f7e-0c55-4d7c-9a51-0a4a3a7d9c11"
const B = "6b1f0f7e-0c55-4d7c-9a51-0a4a3a7d9c12"

test("koleksi berisi 200 desain, 50 per cabang, unik dan punya gambar kecil", () => {
  assert.equal(COLLECTION.length, 200)
  assert.equal(new Set(COLLECTION.map(d => d.code)).size, 200)
  assert.equal(new Set(COLLECTION.map(d => d.name)).size, 200)
  for (const branch of ["sb", "pd", "lr", "es"] as const) assert.equal(filterCollection({ branch }).length, 50)
  for (const d of COLLECTION) {
    assert.ok(isDesignCode(d.code) && d.styles.length > 0, d.code)
    assert.ok([...d.colors, d.trim].every(c => /^#[0-9a-f]{6}$/.test(c)), d.code)
    assert.ok(fs.existsSync(`public/merch/koleksi/${d.code}.webp`), d.code)
  }
})

test("setiap desain koleksi menghasilkan spesifikasi yang lolos validasi server", () => {
  for (const d of COLLECTION) {
    const s = st.initialState({ design: d.code })
    const r = validateArt(JSON.parse(JSON.stringify(s.art)))
    assert.ok(r.ok, d.code)
    assert.equal(st.designPayload(s, null).input.colors.length, 3)
  }
})

test("validateArt menolak isi asing, terlalu banyak lapisan, dan aset tidak valid", () => {
  const art = st.initialState({ design: "SB-01" }).art
  const layer = { id: "l1", type: "text", side: "front", x: 200, y: 200, scale: 1, rot: 0, text: "Kopi", color: "#ffffff" }
  assert.equal(validateArt({ ...art, layers: [layer] }).ok, true)
  assert.equal(validateArt({ ...art, script: 1 }).ok, false)
  assert.equal(validateArt({ ...art, design: "SB-51" }).ok, false)
  assert.equal(validateArt({ ...art, design: null }).ok, false)
  assert.equal(validateArt({ ...art, team: "<b>x</b>" }).ok, false)
  assert.equal(validateArt({ ...art, parts: { ...art.parts, collar: "red" } }).ok, false)
  assert.equal(validateArt({ ...art, layers: [layer, layer] }).ok, false)
  assert.equal(validateArt({ ...art, layers: [{ ...layer, x: 9999 }] }).ok, false)
  assert.equal(validateArt({ ...art, layers: [{ ...layer, type: "image", assetId: "../x" }] }).ok, false)
  assert.equal(validateArt({ ...art, layers: Array.from({ length: MAX_LAYERS + 1 }, (_, i) => ({ ...layer, id: `l${i}` })) }).ok, false)
})

test("lapisan: tambah sampai batas, geser tetap di badan, urutan, dan ganti id aset", () => {
  let s = st.initialState({ design: "SB-01" })
  for (let i = 0; i < MAX_LAYERS; i++) s = st.addLayer(s, { type: "image", side: "front", assetId: A }).state
  assert.equal(st.addLayer(s, { type: "image", side: "front", assetId: A }).id, null)
  const [first, second] = s.art.layers
  s = st.patchLayer(s, first.id, { x: -500, scale: 99 })
  assert.deepEqual([s.art.layers[0].x, s.art.layers[0].scale], [40, 4])
  s = st.moveLayer(s, first.id, 1)
  assert.equal(s.art.layers[0].id, second.id)
  s = st.replaceAssetIds({ ...s, logoId: A }, { [A]: B })
  assert.equal(s.logoId, B)
  assert.deepEqual(artAssetIds(s.art), [B])
  assert.ok(validateArt(s.art).ok)
})

test("ganti desain mempertahankan nama tim, logo, dan lapisan", () => {
  let s = st.initialState({ design: "SB-01" })
  s = { ...s, logoId: A, art: { ...s.art, team: "Garuda" } }
  s = st.addLayer(s, { type: "text", side: "back", text: "Kopi", color: "#ffffff" }).state
  const n = st.applyDesign(s, "LR-05")
  assert.deepEqual([n.art.team, n.logoId, n.art.layers.length, n.sleeve], ["Garuda", A, 1, "Pendek"])
  assert.deepEqual(n.colors, designByCode("LR-05")!.colors)
  assert.equal(st.initialState({ design: "LR-05" }).sleeve, "Singlet")
  assert.equal(st.applyDesign(s, "XX-01"), s)
})

test("daftar ukuran: jumlah cocok dan nama contoh tidak bocor ke pesanan tanpa nama", () => {
  let s = st.initialState()
  s = { ...s, name: "RAKA", sizes: { M: 2, XL: 3 } }
  assert.equal(st.studioQty(s), 5)
  assert.deepEqual(st.savedNameNumber(s), { name: "", number: "" })
  assert.ok(validateOrderRoster(st.studioRoster(s), 5).ok)
  assert.equal(validateOrderRoster(st.studioRoster(s), 6).ok, false)
  const named = { ...s, mode: "names" as const, players: [{ name: "Raka", number: "10", size: "L" }] }
  assert.deepEqual(st.studioRoster(named), [{ name: "RAKA", number: "10", size: "L", qty: 1 }])
  for (const bad of [[], [{ size: "XXL", qty: 1 }], [{ size: "L", qty: 0 }], [{ size: "L", qty: 1, name: "=SUM(1)" }], [{ size: "L", qty: 1, number: "1234" }]]) {
    assert.equal(validateOrderRoster(bad, 1).ok, false)
  }
})

test("setiap kota di Indonesia punya zona ongkir", () => {
  for (const p of PROVINCES) for (const city of REGENCIES[p.code]) assert.ok(zoneForDestination(p.code, city), `${p.name} ${city}`)
  assert.equal(zoneForDestination("32", "Kota Bekasi"), "Jabodetabek")
  assert.equal(zoneForDestination("32", "Kota Bandung"), "Jawa")
  assert.equal(zoneForDestination("36", "Kota Tangerang Selatan"), "Jabodetabek")
  assert.equal(zoneForDestination("34", "Kota Bandung"), null)
  assert.equal(zoneForDestination("constructor", "x"), null)
  assert.equal(parseDestination({ province: "34", city: "Kabupaten Sleman" }).ok, true)
  assert.equal(parseDestination({ province: "34" }).ok, false)
})

test("bentuk jersey mengikuti olahraga dan lengan", () => {
  assert.equal(artShape("Basket", "Pendek"), "tank")
  assert.equal(artShape("Lari", "Singlet"), "tank")
  assert.equal(artShape("Bola", "Panjang"), "long")
  assert.equal(artShape("Bola", "Pendek"), "tee")
})

test("pemesanan studio baru tutup secara bawaan dan hanya terbuka dengan nilai persis", () => {
  const art = { v: 1 }
  for (const v of [undefined, "", "true", "1", "Enabled", " enabled"]) {
    assert.equal(artOrdersOpen({ MERCH_ART_ORDERS: v }), false)
    assert.equal(artOrderBlocked({ art }, { MERCH_ART_ORDERS: v }), true)
  }
  assert.equal(artOrderBlocked({ art }, { MERCH_ART_ORDERS: "enabled" }), false)
  // Desain dan pesanan lama tidak pernah tertahan.
  for (const old of [null, undefined, {}, { art: null }]) assert.equal(artOrderBlocked(old, {}), false)
})

test("harga, pesanan, dan pembayaran semuanya memeriksa gerbang yang sama", () => {
  const src = (f: string) => fs.readFileSync(`src/lib/merch/${f}.ts`, "utf8")
  assert.equal(src("pricing").match(/artOrderBlocked\((oldSpec|design)\)/g)?.length, 2)
  const orders = src("orders")
  assert.ok(orders.indexOf("artOrderBlocked(quote.spec)") > 0 && orders.indexOf("artOrderBlocked(quote.spec)") < orders.indexOf("merch_reserve_quote"))
  const pay = src("payments")
  const gate = pay.indexOf("artOrderBlocked(order.snapshot?.design)")
  assert.ok(gate > 0 && gate < pay.indexOf("part.checkout_url") && gate < pay.indexOf("await createDokuPayment("))
})

test("ukuran dan tujuan yang disimpan terbuka lagi bersama desainnya", () => {
  const sizes = { ...st.initialState(), sizes: { M: 2, XL: 3 }, province: "34", city: "Kota Yogyakarta" }
  const back = st.withSavedOrder(st.initialState(), { roster: st.studioRoster(sizes), province_code: "34", city: "Kota Yogyakarta" })
  assert.deepEqual([back.sizes, back.province, back.city], [sizes.sizes, "34", "Kota Yogyakarta"])
  const named = { ...st.initialState(), mode: "names" as const, players: [{ name: "RAKA", number: "7", size: "M" }, { name: "BIMA", number: "9", size: "L" }] }
  assert.deepEqual(st.withSavedOrder(st.initialState(), { roster: st.studioRoster(named) }).players, named.players)
  assert.deepEqual(st.withSavedOrder(st.initialState(), null), st.initialState())
})
