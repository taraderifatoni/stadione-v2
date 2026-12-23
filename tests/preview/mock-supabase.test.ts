import test, { after, before } from "node:test"
import assert from "node:assert/strict"
import type { Server } from "node:http"
import { loadFixtureData, startMockServer } from "../../scripts/preview/mock-supabase.mjs"

let server: Server
let baseUrl: string

before(async () => {
  const started = await startMockServer({ host: "127.0.0.1", port: 0 })
  server = started.server
  baseUrl = started.url
})

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()))
  })
})

async function getJson<T = unknown>(
  pathname: string,
  headers?: Record<string, string>
): Promise<{ status: number; data: T; headers: Headers }> {
  const res = await fetch(`${baseUrl}${pathname}`, { headers })
  const data = (await res.json()) as T
  return { status: res.status, data, headers: res.headers }
}

test("filter eq. menyaring venue berdasarkan kota dan status", async () => {
  const { status, data } = await getJson<Array<{ name: string; city: string; status: string }>>(
    "/rest/v1/venues?select=name,city,status&city=eq.Jakarta&status=eq.active"
  )
  assert.equal(status, 200)
  assert.ok(data.length >= 2)
  assert.ok(data.every((v) => v.city === "Jakarta" && v.status === "active"))
})

test("filter in. menyaring venue dari daftar kota tertentu", async () => {
  const { status, data } = await getJson<Array<{ name: string; city: string }>>(
    "/rest/v1/venues?select=name,city&city=in.(Surabaya,Yogyakarta)"
  )
  assert.equal(status, 200)
  assert.ok(data.length >= 4)
  assert.ok(data.every((v) => v.city === "Surabaya" || v.city === "Yogyakarta"))
  assert.ok(data.some((v) => v.city === "Surabaya"))
  assert.ok(data.some((v) => v.city === "Yogyakarta"))
})

test("filter ilike. cocok tanpa membedakan huruf besar-kecil", async () => {
  const { status, data } = await getJson<Array<{ name: string }>>(
    "/rest/v1/venues?select=name&name=ilike.%25futsal%25"
  )
  assert.equal(status, 200)
  assert.ok(data.length >= 2)
  assert.ok(data.every((v) => v.name.toLowerCase().includes("futsal")))
})

test("filter or= menggabungkan beberapa kondisi", async () => {
  const { status, data } = await getJson<Array<{ name: string; city: string }>>(
    "/rest/v1/venues?select=name,city&or=(name.ilike.%25gym%25,slug.ilike.%25academy%25)"
  )
  assert.equal(status, 200)
  assert.equal(data.length, 2)
  assert.ok(data.some((v) => v.name.toLowerCase().includes("gym")))
  assert.ok(data.some((v) => v.city === "Yogyakarta"))
})

test("order= mengurutkan ascending dan descending untuk teks dan angka", async () => {
  const asc = await getJson<Array<{ name: string }>>("/rest/v1/venues?select=name&order=name.asc")
  assert.equal(asc.status, 200)
  const namesAsc = asc.data.map((v) => v.name)
  assert.deepEqual(namesAsc, [...namesAsc].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))

  const desc = await getJson<Array<{ base_price: number }>>(
    "/rest/v1/pricing_rules?select=base_price&order=base_price.desc"
  )
  assert.equal(desc.status, 200)
  const prices = desc.data.map((r) => r.base_price)
  assert.ok(prices.length > 0)
  for (let i = 1; i < prices.length; i += 1) {
    assert.ok(prices[i - 1] >= prices[i], `expected ${prices[i - 1]} >= ${prices[i]}`)
  }
})

test("limit= membatasi jumlah baris yang dikembalikan", async () => {
  const { status, data } = await getJson<Array<{ id: string }>>("/rest/v1/venues?select=id&limit=3")
  assert.equal(status, 200)
  assert.equal(data.length, 3)
})

test("select dengan embed venues(name) mengembalikan objek bersarang dari data contoh", async () => {
  const { status, data } = await getJson<Array<{ id: string; venues: { name: string } | null }>>(
    "/rest/v1/academies?select=*,venues(name)&limit=5"
  )
  assert.equal(status, 200)
  assert.ok(data.length >= 1)
  assert.ok(data[0].venues && typeof data[0].venues.name === "string" && data[0].venues.name.length > 0)
})

test("Accept single object mengembalikan objek tunggal atau 406 bila kosong", async () => {
  const ok = await getJson<{ slug: string; name: string }>(
    "/rest/v1/venues?select=slug,name&slug=eq.garuda-futsal-arena",
    { Accept: "application/vnd.pgrst.object+json" }
  )
  assert.equal(ok.status, 200)
  assert.equal(ok.data.slug, "garuda-futsal-arena")

  const missing = await getJson<{ code: string }>(
    "/rest/v1/venues?select=slug&slug=eq.tidak-ada",
    { Accept: "application/vnd.pgrst.object+json" }
  )
  assert.equal(missing.status, 406)
  assert.equal(missing.data.code, "PGRST116")
})

test("POST, PATCH, DELETE dikembalikan 405 karena server read-only", async () => {
  for (const method of ["POST", "PATCH", "DELETE"]) {
    const res = await fetch(`${baseUrl}/rest/v1/venues`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test" }),
    })
    assert.equal(res.status, 405, `method ${method} harus mengembalikan 405`)
  }
})

test("GET /auth/v1/user mengembalikan 401 untuk tamu", async () => {
  const res = await fetch(`${baseUrl}/auth/v1/user`)
  assert.equal(res.status, 401)
})

test("data contoh memenuhi spesifikasi 8 venue, 3 kota, dan 3 venue bookable non-placeholder", () => {
  const data = loadFixtureData()
  assert.equal(data.venues.length, 8)

  const cities = new Set(data.venues.map((v) => String(v.city)))
  assert.deepEqual([...cities].sort(), ["Jakarta", "Surabaya", "Yogyakarta"])

  assert.equal(data.venue_roles.length, 3)
  assert.ok(data.venue_roles.every((r) => r.role === "owner"))

  const ownerVenueIds = new Set(data.venue_roles.map((r) => String(r.venue_id)))
  const courtVenueMap = new Map(data.courts.map((c) => [String(c.id), String(c.venue_id)]))
  const pricedVenues = new Set<string>()
  for (const rule of data.pricing_rules) {
    assert.notEqual(rule.base_price, 100000)
    assert.notEqual(rule.base_price, 150000)
    const vid = courtVenueMap.get(String(rule.court_id))
    if (vid) pricedVenues.add(vid)
  }
  assert.deepEqual([...pricedVenues].sort(), [...ownerVenueIds].sort())
  assert.ok(data.academies.length >= 1)
  assert.ok(data.programs.length >= 1)
  assert.ok(data.membership_plans.length >= 1)
})
