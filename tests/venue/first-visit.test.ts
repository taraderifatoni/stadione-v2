import test from "node:test"
import assert from "node:assert/strict"
import { firstVisitConfig, normalizeWhatsapp, validateFirstVisit, visitDates, visitSlots } from "../../src/lib/first-visit.ts"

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
