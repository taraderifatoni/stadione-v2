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

// Papan jadwal dashboard membaca row.courts?.name. Baris dari dashboard harus punya nama lapangan asli.
test("jadwal dashboard memakai nama lapangan asli, bukan jatuh ke 'Lapangan'", () => {
  const raw = { id: "b9", start_time: "09:00", status: "paid", court_slots: { courts: { name: "Lapangan C" } }, venues: { name: "GOR X" } }
  const shaped = withCourtName(raw)
  assert.equal(shaped.courts?.name ?? "Lapangan", "Lapangan C")
})

test("route dashboard membentuk jadwal lewat withCourtName", () => {
  const text = readFileSync(path.join(process.cwd(), "src/app/api/admin/dashboard/route.ts"), "utf8")
  assert.match(text, /schedule:\s*\(todayBookings\.data[^)]*\)\.map\(\(row\)\s*=>\s*withCourtName/)
})

test("laporan venue memakai nama lapangan dari baris yang sudah dibentuk", () => {
  const text = readFileSync(path.join(process.cwd(), "src/app/admin/w/[slug]/reports/page.tsx"), "utf8")
  assert.match(text, /withCourtName\(row\)/)
  assert.match(text, /b\.courts\?\.name/)
})
