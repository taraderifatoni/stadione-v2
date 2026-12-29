import test from "node:test"
import assert from "node:assert/strict"
import { ageInRange, ageOn, birthYears, parseAgeRange, validateEnrollInput } from "../../src/lib/academy-enroll.ts"
import { clearDraft, loadDraft, saveDraft, type DraftStorage } from "../../src/lib/auth-return.ts"

const TODAY = "2026-12-26"
const PID = "11111111-1111-4111-8111-111111111111"
const jfm = parseAgeRange("11-17+")
const base = { programId: PID, childName: "Rafi Pratama", gender: "male", filler: "wali", relationship: "ayah", contactWhatsapp: "0812-3456-7890" }

test("rentang usia dari teks program", () => {
  assert.deepEqual(jfm, { min: 11, max: null })
  assert.deepEqual(parseAgeRange("11-17"), { min: 11, max: 17 })
  assert.deepEqual(parseAgeRange("U-12"), { min: 3, max: 12 })
  assert.deepEqual(parseAgeRange(null), { min: 3, max: 18 })
  assert.deepEqual(parseAgeRange("Semua usia"), { min: 3, max: 18 })
})
test("tahun lahir mengikuti program: tanpa balita, tanpa batas atas untuk '+'", () => {
  const ys = birthYears(jfm, 2026)
  assert.equal(ys[0], 2015) // usia 11
  assert.ok(ys.includes(2007) && ys.includes(1990)) // 19 tahun ke atas tidak disembunyikan
  assert.ok(!ys.includes(2023))
  const closed = birthYears(parseAgeRange("11-17"), 2026)
  assert.equal(closed.at(-1), 2008) // usia 17 penuh paling awal lahir 2008 (bisa 2008-12)
})
test("server menolak usia di luar program dan menerima 19 tahun ke atas", () => {
  assert.equal(validateEnrollInput({ ...base, birthDate: "2023-05-01" }, TODAY, jfm, { interest: true }).ok, false) // 3 tahun
  assert.equal(validateEnrollInput({ ...base, birthDate: "2016-01-01" }, TODAY, jfm, { interest: true }).ok, false) // 10 tahun
  assert.equal(validateEnrollInput({ ...base, birthDate: "2015-06-01" }, TODAY, jfm, { interest: true }).ok, true) // 11 tahun
  const adult = validateEnrollInput({ ...base, filler: "pemain", relationship: "", birthDate: "2005-03-03" }, TODAY, jfm, { interest: true })
  assert.ok(adult.ok && adult.value.relationship === "pemain" && !adult.value.guardianName) // 21 tahun sendiri, tanpa wali
})
test("pemain di bawah 18 boleh kirim minat sendiri hanya dengan nama dan WhatsApp wali", () => {
  const minor = { ...base, filler: "pemain", relationship: "", birthDate: "2010-05-05" } // 16 tahun
  assert.equal(validateEnrollInput(minor, TODAY, jfm, { interest: true }).ok, false) // tanpa nama wali
  const ok = validateEnrollInput({ ...minor, guardianName: "Budi Santoso" }, TODAY, jfm, { interest: true })
  assert.ok(ok.ok && ok.value.guardianName === "Budi Santoso" && ok.value.contactWhatsapp === "6281234567890")
  assert.equal(validateEnrollInput({ ...minor, guardianName: "Budi", contactWhatsapp: "" }, TODAY, jfm, { interest: true }).ok, false) // tanpa WhatsApp
})
test("pendaftaran berbayar untuk pemain di bawah 18 harus oleh wali; 18+ boleh sendiri", () => {
  const minor = { ...base, filler: "pemain", relationship: "", birthDate: "2010-05-05", guardianName: "Budi Santoso" }
  assert.equal(validateEnrollInput(minor, TODAY, jfm, { interest: false }).ok, false)
  assert.equal(validateEnrollInput({ ...minor, filler: "wali", relationship: "ayah" }, TODAY, jfm, { interest: false }).ok, true)
  assert.equal(validateEnrollInput({ ...minor, birthDate: "2008-01-01", guardianName: undefined }, TODAY, jfm, { interest: false }).ok, true) // 18 tahun
})
test("batas usia program tertutup dan nomor tidak valid ditolak", () => {
  const closed = parseAgeRange("11-17")
  assert.equal(validateEnrollInput({ ...base, birthDate: "2004-01-01" }, TODAY, closed, { interest: true }).ok, false)
  assert.equal(validateEnrollInput({ ...base, birthDate: "2015-06-01", contactWhatsapp: "123" }, TODAY, jfm, { interest: true }).ok, false)
  assert.equal(ageOn("2015-12-27", TODAY), 10)
  assert.ok(ageInRange(40, jfm))
})

function memory(): DraftStorage { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) } }
test("draf: tersimpan, kedaluwarsa 60 menit, dan terhapus setelah terkirim", () => {
  const s = memory()
  saveDraft("k", { name: "Sari" }, 1000, s)
  assert.deepEqual(loadDraft("k", 1000 + 59 * 60_000, s), { name: "Sari" })
  assert.equal(loadDraft("k", 1000 + 61 * 60_000, s), null)
  saveDraft("k", { a: 1 }, 5000, s); clearDraft("k", s)
  assert.equal(loadDraft("k", 5000, s), null)
})

test("startLabel: tanggal mulai program", async () => {
  const { startLabel } = await import("../../src/lib/academy-enroll.ts")
  assert.equal(startLabel("2027-02-01"), "Mulai 1 Februari 2027")
  assert.equal(startLabel(null), "")
  assert.equal(startLabel("bukan tanggal"), "")
})

test("syarat pembatalan JFM: versi dan angka sesuai keputusan Tara", async () => {
  const { termsFor } = await import("../../src/lib/academy-terms.ts")
  const t = termsFor("jfm-2027-2")!
  assert.equal(t.refundPercent, 80)
  assert.equal(t.refundUntil, "2027-01-25")
  assert.ok(t.lines.some((l) => l.includes("80%") && l.includes("20%")))
  assert.ok(!t.lines.some((l) => /Rp\s?\d/.test(l)), "syarat tidak memuat nominal")
  assert.equal(termsFor("tidak-ada"), null)
})

test("WhatsApp wajib untuk semua pendaftaran (kabar lokasi)", () => {
  const r = validateEnrollInput({ programId: PID, childName: "Rafi Pratama", birthDate: "2012-03-04", gender: "male", filler: "wali", relationship: "ayah" }, TODAY, jfm)
  assert.equal(r.ok, false)
})

test("pesan pembuka chat biaya memuat yang dibutuhkan admin", async () => {
  const { inquiryMessage } = await import("../../src/lib/academy-inquiry.ts")
  const m = inquiryMessage("Program JFM", "usia 11 tahun ke atas", "U-15", { programId: PID, childName: "Rafi Pratama", birthDate: "2012-03-04", gender: "male", filler: "wali", relationship: "ayah", contactWhatsapp: "6281211112222" })
  for (const x of ["Program JFM", "usia 11 tahun ke atas", "Orang tua / wali (Ayah)", "Rafi Pratama", "2012-03-04", "U-15", "6281211112222"]) assert.ok(m.includes(x), x)
  assert.ok(!/Rp\s?\d/.test(m))
})
