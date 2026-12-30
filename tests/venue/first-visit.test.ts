import test from "node:test"
import assert from "node:assert/strict"
import { firstVisitConfig, venueProfile, normalizeWhatsapp, validateFirstVisit, visitDates, visitSlots } from "../../src/lib/first-visit.ts"

const cfg = firstVisitConfig("wondher-gym")!
const now = new Date("2026-12-26T05:00:00Z")
const ok = { kind: "pilates", date: "2026-12-28", time: "10:00", name: "Sari Dewi", whatsapp: "0812-3456-7890" }

test("jam: tiap jam penuh dari buka sampai sebelum tutup", () => {
  const s = visitSlots("06:00", "21:00")
  assert.equal(s[0], "06:00"); assert.equal(s.at(-1), "20:00"); assert.equal(s.length, 15)
  assert.deepEqual(visitSlots(undefined, undefined), [])
})
test("tanggal: besok sampai 14 hari (WIB)", () => {
  const d = visitDates(now)
  assert.equal(d.length, 14); assert.equal(d[0].value, "2026-12-27")
})
test("whatsapp dinormalkan", () => {
  assert.equal(normalizeWhatsapp("0812-3456-7890"), "6281234567890")
  assert.equal(normalizeWhatsapp("+62 812 3456 7890"), "6281234567890")
  assert.equal(normalizeWhatsapp("12345"), null)
})
test("validasi menerima isian benar dan menolak yang salah", () => {
  const h = { open: "06:00", close: "21:00" }
  assert.equal(validateFirstVisit(cfg, h, ok, now).ok, true)
  assert.equal(validateFirstVisit(cfg, h, { ...ok, time: "21:00" }, now).ok, false)
  assert.equal(validateFirstVisit(cfg, h, { ...ok, time: "05:00" }, now).ok, false)
  assert.equal(validateFirstVisit(cfg, h, { ...ok, date: "2026-12-26" }, now).ok, false)
  assert.equal(validateFirstVisit(cfg, h, { ...ok, kind: "yoga" }, now).ok, false)
  assert.equal(validateFirstVisit(cfg, { open: null, close: null }, ok, now).ok, false)
})

import { visitOutcomeMessage, isFirstVisitConversation } from "../../src/lib/first-visit.ts"
import { canAccess, type CsActor, type CsConversation } from "../../src/lib/cs/access.ts"

const hrs = { open: "06:00", close: "21:00" }
test("tanggapan tempat: konfirmasi, usul, tolak, dan salah isi", () => {
  const c = visitOutcomeMessage("Wondher", hrs, { outcome: "confirm" }, { date: "2026-12-28", time: "10:00" }, now)
  assert.ok(c.ok && c.resolve && c.text.includes("10:00"))
  const s = visitOutcomeMessage("Wondher", hrs, { outcome: "suggest", date: "2026-12-29", time: "09:00" }, {}, now)
  assert.ok(s.ok && !s.resolve)
  assert.equal(visitOutcomeMessage("Wondher", hrs, { outcome: "suggest", date: "2026-12-29", time: "22:00" }, {}, now).ok, false)
  const d = visitOutcomeMessage("Wondher", hrs, { outcome: "decline", reason: "penuh" }, {}, now)
  assert.ok(d.ok && d.resolve)
  assert.equal(visitOutcomeMessage("Wondher", hrs, { outcome: "decline", reason: "xx" }, {}, now).ok, false)
  assert.equal(visitOutcomeMessage("Wondher", hrs, { outcome: "hapus" }, {}, now).ok, false)
})

test("permintaan kunjungan pertama hanya terbaca tim venue itu sendiri", () => {
  const none: CsActor = { userId: "u0", platformAdmin: false, merchAdmin: false, venueIds: [], vendorIds: [] }
  const conv = { requester_id: "cust", scope: "venue", venue_id: "wondher", vendor_id: null, topic: "member", subject: "Kunjungan pertama Wondher · Pilates" } as CsConversation
  assert.ok(isFirstVisitConversation(conv))
  assert.equal(canAccess({ ...none, userId: "mgrW", venueIds: ["wondher"] }, conv), "staff")
  assert.equal(canAccess({ ...none, userId: "mgrOther", venueIds: ["lain"] }, conv), null) // manajer venue lain
  assert.equal(canAccess({ ...none, userId: "ownerMerch", vendorIds: ["m1"], merchAdmin: true }, conv), null)
  assert.equal(canAccess({ ...none, userId: "cust" }, conv), "customer")
  assert.equal(canAccess({ ...none, userId: "other" }, conv), null)
})

test("konfirmasi sesudah usul waktu memakai kata 'disepakati', bukan waktu awal", () => {
  const c = visitOutcomeMessage("Wondher", hrs, { outcome: "confirm" }, {}, now)
  assert.ok(c.ok && c.text.includes("disepakati") && !c.text.includes("10:00"))
})

test("profil Wondher: bahasa jual, tanpa 'Anda', tanpa nama penyedia pembayaran", () => {
  const p = venueProfile("wondher-gym")!
  assert.ok(p.highlights.length >= 4 && p.programs.length === 3 && p.packages.length >= 1)
  const all = JSON.stringify(p)
  assert.ok(!/\bAnda\b/i.test(all) && !/doku/i.test(all))
  assert.ok(p.packagesNote.includes("bisa berubah"))
  assert.equal(venueProfile("tidak-ada"), undefined)
})
