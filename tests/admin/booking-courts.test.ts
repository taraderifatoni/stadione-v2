import test from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { withCourtName } from "../../src/lib/admin/booking-courts.ts"

test("withCourtName mengambil nama lapangan dari court_slots -> courts", () => {
  const row = withCourtName({ id: "b1", court_slots: { courts: { name: "Lapangan A" } } })
  assert.equal(row.courts?.name, "Lapangan A")
  assert.equal("court_slots" in row, false)
})

test("withCourtName menerima relasi berbentuk array dan baris tanpa slot", () => {
  assert.equal(withCourtName({ id: "b2", court_slots: [{ courts: [{ name: "Lapangan B" }] }] }).courts?.name, "Lapangan B")
  assert.equal(withCourtName({ id: "b3", court_slots: null }).courts, null)
})

// bookings tidak punya court_id di produksi: embed courts(...) langsung dari bookings akan gagal (PGRST200).
test("route admin tidak embed courts(...) langsung dari bookings", () => {
  const root = path.join(process.cwd(), "src/app/api/admin")
  const offenders: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name.endsWith(".ts")) {
        const text = readFileSync(full, "utf8")
        if (/from\("bookings"\)\s*\.select\("[^"]*(^|[ ,])courts\(/.test(text)) offenders.push(full)
      }
    }
  }
  walk(root)
  assert.deepEqual(offenders, [])
})
