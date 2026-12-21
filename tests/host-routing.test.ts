import test from "node:test"
import assert from "node:assert/strict"
import { classifyHost, guardPublicHost } from "../src/lib/host-routing.ts"

test("hanya host persis admin/pos yang dikenali", () => {
  assert.equal(classifyHost("admin.stadione.pro"), "admin")
  assert.equal(classifyHost("ADMIN.stadione.pro:443"), "admin")
  assert.equal(classifyHost("pos.stadione.pro"), "pos")
  assert.equal(classifyHost("admin.localhost:3000"), "admin")
  assert.equal(classifyHost("admin.evil.com"), "public")
  assert.equal(classifyHost("31.97.49.146:3000"), "public")
  assert.equal(classifyHost(null), "public")
})

test("stadione.pro/admin dan /pos diarahkan ke subdomain", () => {
  assert.deepEqual(guardPublicHost("stadione.pro", "/admin/dashboard", "?a=1"),
    { action: "redirect", location: "https://admin.stadione.pro/admin/dashboard?a=1" })
  assert.deepEqual(guardPublicHost("www.stadione.pro", "/pos"),
    { action: "redirect", location: "https://pos.stadione.pro/pos" })
})

test("IP mentah / port 3000 / host palsu dapat 404", () => {
  assert.deepEqual(guardPublicHost("31.97.49.146:3000", "/admin"), { action: "not_found" })
  assert.deepEqual(guardPublicHost("admin.evil.com", "/pos/x"), { action: "not_found" })
})

test("rute publik lain tidak tersentuh", () => {
  assert.deepEqual(guardPublicHost("stadione.pro", "/administrator"), { action: "next" })
  assert.deepEqual(guardPublicHost("stadione.pro", "/venues"), { action: "next" })
})
