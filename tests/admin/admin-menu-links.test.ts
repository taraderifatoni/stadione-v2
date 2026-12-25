import test from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { adminHostRewrite } from "../../src/lib/host-routing.ts"

const root = process.cwd()
const shell = readFileSync(path.join(root, "src/components/admin/AdminShell.tsx"), "utf8")
const menuHrefs = [...new Set([...shell.matchAll(/href: "([^"]+)"/g)].map((m) => m[1]))]

// Setiap tautan menu di host admin harus berakhir di halaman yang ada. Tidak ada yang boleh 404.
function pageFileFor(internalPath: string): string {
  return path.join(root, "src/app", internalPath, "page.tsx")
}

test("menu admin punya tautan yang terdeteksi", () => {
  assert.ok(menuHrefs.length >= 15, `hanya ${menuHrefs.length} tautan terbaca`)
})

for (const href of menuHrefs) {
  test(`tautan menu ${href} di host admin membuka halaman yang ada`, () => {
    const internal = adminHostRewrite(href) ?? href
    assert.ok(existsSync(pageFileFor(internal)), `${href} -> ${internal}: page.tsx tidak ada`)
  })
}

test("/merch/admin dan /merch/my di host admin tidak diberi awalan /admin", () => {
  assert.equal(adminHostRewrite("/merch/admin"), null)
  assert.equal(adminHostRewrite("/merch/admin/vendor"), null)
  assert.equal(adminHostRewrite("/merch/my"), null)
})

test("path admin biasa diberi awalan /admin, path yang sudah /admin tidak", () => {
  assert.equal(adminHostRewrite("/bookings"), "/admin/bookings")
  assert.equal(adminHostRewrite("/admin/bookings"), null)
  assert.equal(adminHostRewrite("/login"), null)
})
