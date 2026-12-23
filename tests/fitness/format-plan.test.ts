import test from "node:test"
import assert from "node:assert/strict"
import {
  formatBillingLabel,
  formatBillingPeriod,
  formatPlanBenefits,
  formatPlanPrice,
  formatRupiahAmount,
  formatVisitPackageMeta,
  selectFitnessVenues,
} from "../../src/lib/fitness/format-plan.ts"

test("formatRupiahAmount memformat angka dan string nominal ke format Rupiah", () => {
  assert.equal(formatRupiahAmount(250000), "Rp 250.000")
  assert.equal(formatRupiahAmount("2850000"), "Rp 2.850.000")
  assert.equal(formatRupiahAmount(0), "Rp 0")
  assert.equal(formatRupiahAmount(-5000), "Rp 0")
  assert.equal(formatRupiahAmount(null), "Rp 0")
  assert.equal(formatRupiahAmount("bukan-angka"), "Rp 0")
})

test("formatBillingPeriod dan formatBillingLabel menerjemahkan siklus tagihan dengan tepat", () => {
  assert.equal(formatBillingPeriod("monthly"), "bulan")
  assert.equal(formatBillingPeriod("quarterly"), "3 bulan")
  assert.equal(formatBillingPeriod("semi_annual"), "6 bulan")
  assert.equal(formatBillingPeriod("yearly"), "tahun")
  assert.equal(formatBillingPeriod("weekly"), "minggu")
  assert.equal(formatBillingPeriod("daily"), "hari")
  assert.equal(formatBillingPeriod("custom"), "periode")
  assert.equal(formatBillingPeriod(undefined), "periode")

  assert.equal(formatBillingLabel("monthly"), "Bulanan")
  assert.equal(formatBillingLabel("quarterly"), "3 Bulan")
  assert.equal(formatBillingLabel("yearly"), "Tahunan")
  assert.equal(formatBillingLabel(""), "Reguler")
})

test("formatPlanPrice menggabungkan harga dan periode dengan format konsisten", () => {
  assert.equal(formatPlanPrice(250000, "monthly"), "Rp 250.000 / bulan")
  assert.equal(formatPlanPrice(799000, "quarterly"), "Rp 799.000 / 3 bulan")
  assert.equal(formatPlanPrice(2850000, "yearly"), "Rp 2.850.000 / tahun")
  assert.equal(formatPlanPrice("299000", "MONTHLY"), "Rp 299.000 / bulan")
  assert.equal(formatPlanPrice(150000, "weekly"), "Rp 150.000 / minggu")
})

test("formatPlanBenefits membaca manfaat dari objek, array, maupun JSON string", () => {
  assert.deepEqual(
    formatPlanBenefits({
      gym_access: true,
      group_class: true,
      locker: true,
      pt_sessions: 4,
      sauna: true,
      pool: false,
    }),
    [
      "Akses penuh area gym",
      "Kelas grup termasuk",
      "Loker pribadi",
      "4 sesi personal trainer",
      "Akses sauna & pemulihan",
    ]
  )

  assert.deepEqual(
    formatPlanBenefits(["Akses 24 jam", { label: "Konsultasi nutrisi" }, ""]),
    ["Akses 24 jam", "Konsultasi nutrisi"]
  )

  assert.deepEqual(
    formatPlanBenefits('{"gym_access":true,"guest_pass":2}'),
    ["Akses penuh area gym", "2x tiket tamu"]
  )

  assert.deepEqual(formatPlanBenefits(null), [])
  assert.deepEqual(formatPlanBenefits(""), [])
  assert.deepEqual(formatPlanBenefits("Gratis kelas yoga"), ["Gratis kelas yoga"])
})

test("formatVisitPackageMeta membentuk keterangan kunjungan dan masa berlaku", () => {
  assert.equal(formatVisitPackageMeta(5, 60), "5x kunjungan · Berlaku 60 hari")
  assert.equal(formatVisitPackageMeta(10, 90), "10x kunjungan · Berlaku 90 hari")
  assert.equal(formatVisitPackageMeta(3, 0), "3x kunjungan")
  assert.equal(formatVisitPackageMeta(0, 30), "Berlaku 30 hari")
})

test("selectFitnessVenues mengutamakan venue domain membership dan fallback bila kosong", () => {
  const mixed = [
    { id: "v1", name: "Futsal A", active_domains: ["booking"] },
    { id: "v2", name: "Power Gym", active_domains: ["membership"] },
    { id: "v3", name: "Hybrid Club", active_domains: ["booking", "membership"] },
  ]
  assert.deepEqual(
    selectFitnessVenues(mixed).map((v) => v.id),
    ["v2", "v3"]
  )

  const bookingOnly = [
    { id: "v1", name: "Futsal A", active_domains: ["booking"] },
    { id: "v4", name: "Basket B", active_domains: ["booking"] },
  ]
  assert.deepEqual(
    selectFitnessVenues(bookingOnly).map((v) => v.id),
    ["v1", "v4"]
  )
})
