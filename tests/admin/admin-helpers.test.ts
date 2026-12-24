import test from "node:test"
import assert from "node:assert/strict"
import {
  buildWorkspaceHref,
  filterVenues,
  formatBenefitsForInput,
  formatDateId,
  formatDomainLabel,
  formatRoleLabel,
  formatRupiah,
  formatRupiahCompact,
  formatShortTime,
  formatStatusMeta,
  getAdminPageMeta,
  isAdminNavActive,
  isCmsPath,
  isWorkspaceNavActive,
  isWorkspacePath,
  normalizeAdminPath,
  parseActiveDomains,
  parseBenefitsInput,
} from "../../src/components/admin/admin-helpers.ts"

test("deteksi path workspace dan cms bekerja untuk path /admin maupun subdomain", () => {
  assert.equal(isWorkspacePath("/admin/w/gor-sriwedari"), true)
  assert.equal(isWorkspacePath("/admin/w/gor-sriwedari/bookings"), true)
  assert.equal(isWorkspacePath("/w/gor-sriwedari"), true)
  assert.equal(isWorkspacePath("/admin/venues"), false)
  assert.equal(isWorkspacePath("/venues"), false)

  assert.equal(isCmsPath("/admin/cms"), true)
  assert.equal(isCmsPath("/cms"), true)
  assert.equal(isCmsPath("/admin/dashboard"), false)
})

test("normalizeAdminPath dan isAdminNavActive menangani path dengan dan tanpa prefix /admin", () => {
  assert.equal(normalizeAdminPath("/"), "/admin/dashboard")
  assert.equal(normalizeAdminPath("/admin"), "/admin/dashboard")
  assert.equal(normalizeAdminPath("/venues/"), "/admin/venues")
  assert.equal(normalizeAdminPath("/admin/venues"), "/admin/venues")

  assert.equal(isAdminNavActive("/venues", "/admin/venues"), true)
  assert.equal(isAdminNavActive("/admin/dashboard", "/admin/dashboard"), true)
  assert.equal(isAdminNavActive("/admin/bookings", "/admin/dashboard"), false)
  assert.equal(getAdminPageMeta("/venue-applications").title, "Pengajuan Venue")
  assert.equal(getAdminPageMeta("/admin/fees").title, "Biaya Platform")
})

test("buildWorkspaceHref dan isWorkspaceNavActive membentuk dan mencocokkan tautan ruang kerja venue", () => {
  assert.equal(buildWorkspaceHref("gor-jogja"), "/admin/w/gor-jogja")
  assert.equal(buildWorkspaceHref("gor-jogja", "bookings"), "/admin/w/gor-jogja/bookings")
  assert.equal(buildWorkspaceHref("gor-jogja", "/academy/report"), "/admin/w/gor-jogja/academy/report")

  assert.equal(isWorkspaceNavActive("/admin/w/gor-jogja", "gor-jogja"), true)
  assert.equal(isWorkspaceNavActive("/w/gor-jogja", "gor-jogja"), true)
  assert.equal(isWorkspaceNavActive("/admin/w/gor-jogja/bookings", "gor-jogja"), false)
  assert.equal(isWorkspaceNavActive("/admin/w/gor-jogja/bookings", "gor-jogja", "bookings"), true)
  assert.equal(isWorkspaceNavActive("/w/gor-jogja/academy/report", "gor-jogja", "academy"), true)
})

test("formatRoleLabel dan formatStatusMeta menerjemahkan peran dan status sistem ke bahasa Indonesia", () => {
  assert.equal(formatRoleLabel("owner"), "Pemilik")
  assert.equal(formatRoleLabel("manager"), "Manajer")
  assert.equal(formatRoleLabel("staff"), "Staf")
  assert.equal(formatRoleLabel("platform_admin"), "Admin Platform")
  assert.equal(formatRoleLabel("", true), "Admin Platform")
  assert.equal(formatRoleLabel("", false), "Pengelola")

  assert.equal(formatStatusMeta("confirmed").label, "Dikonfirmasi")
  assert.equal(formatStatusMeta("pending").label, "Menunggu")
  assert.equal(formatStatusMeta("expired").label, "Kedaluwarsa")
  assert.equal(formatStatusMeta("cancelled").label, "Dibatalkan")
  assert.equal(formatStatusMeta("approved").label, "Disetujui")
  assert.equal(formatStatusMeta("rejected").label, "Ditolak")
  assert.equal(formatStatusMeta("draft").label, "Draf")
  assert.equal(formatStatusMeta("published").label, "Terbit")
})

test("parseActiveDomains dan formatDomainLabel aman terhadap JSON rusak dan menerjemahkan domain", () => {
  assert.deepEqual(parseActiveDomains(["booking", "academy"]), ["booking", "academy"])
  assert.deepEqual(parseActiveDomains('["booking","membership"]'), ["booking", "membership"])
  assert.deepEqual(parseActiveDomains("{rusak"), ["booking"])
  assert.deepEqual(parseActiveDomains(null), ["booking"])

  assert.equal(formatDomainLabel("booking"), "Booking")
  assert.equal(formatDomainLabel("academy"), "Akademi")
  assert.equal(formatDomainLabel("pos"), "Kasir")
})

test("formatRupiah, formatRupiahCompact, formatShortTime, dan formatDateId memformat nilai dengan konsisten", () => {
  assert.equal(formatRupiah(150000), "Rp 150.000")
  assert.equal(formatRupiah(0), "Rp 0")
  assert.equal(formatRupiah(-10), "Rp 0")
  assert.equal(formatRupiah("tidak-valid"), "Rp 0")

  assert.equal(formatRupiahCompact(0), "Rp 0")
  assert.equal(formatRupiahCompact(5000), "Rp 5.000")
  assert.equal(formatRupiahCompact(250000), "Rp 250 rb")
  assert.equal(formatRupiahCompact(1500000), "Rp 1,5 jt")
  assert.equal(formatRupiahCompact(2000000000), "Rp 2 M")

  assert.equal(formatShortTime("09:00:00"), "09:00")
  assert.equal(formatShortTime("18:30"), "18:30")
  assert.equal(formatShortTime(""), "-")

  assert.equal(formatDateId("bukan-tanggal"), "bukan-tanggal")
  assert.equal(formatDateId(null), "-")
  assert.match(formatDateId("2026-12-24"), /24/)
})

test("filterVenues menyaring daftar venue berdasarkan nama, kota, dan slug", () => {
  const list = [
    { id: "1", name: "GOR Merdeka", city: "Bandung", slug: "gor-merdeka" },
    { id: "2", name: "Arena Padel Selatan", city: "Jakarta Selatan", slug: "padel-selatan" },
  ]
  assert.equal(filterVenues(list, "").length, 2)
  assert.deepEqual(filterVenues(list, "bandung").map((v) => v.id), ["1"])
  assert.deepEqual(filterVenues(list, "padel").map((v) => v.id), ["2"])
  assert.equal(filterVenues(list, "surabaya").length, 0)
})

test("formatBenefitsForInput dan parseBenefitsInput aman dari crash JSON", () => {
  assert.equal(formatBenefitsForInput(["Akses gym 24 jam", "Loker pribadi"]), "Akses gym 24 jam\nLoker pribadi")
  assert.equal(formatBenefitsForInput('{"gym_access":true,"pt_sessions":2}'), "gym access\npt sessions: 2")
  assert.equal(formatBenefitsForInput("{}"), "")

  assert.deepEqual(parseBenefitsInput("Gratis parkir\nHanduk bersih\n"), ["Gratis parkir", "Handuk bersih"])
  assert.deepEqual(parseBenefitsInput('["Akses sauna"]'), ["Akses sauna"])
  assert.deepEqual(parseBenefitsInput("{tidak valid"), ["{tidak valid"])
  assert.deepEqual(parseBenefitsInput(""), [])
})
