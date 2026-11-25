import test from "node:test"
import assert from "node:assert/strict"
import { parseCsv } from "../../src/lib/juara/w05/csv.ts"
import { canCommit, canPreview, previewImport, W05_MAX_FILE_BYTES } from "../../src/lib/juara/w05/player-import.ts"
import { makePreviewPOST } from "../../src/app/api/juara/v1/clubs/players/preview/route.ts"

const CLUB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const HEADER = "full_name,date_of_birth,phv_maturity_stage,is_foreign_quota,is_homegrown_epa,estimated_market_value"
const opts = (csv: string, overrides: Record<string, unknown> = {}) => ({
  csvText: csv, clubId: CLUB, seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD" as const, ...overrides,
})
const post = (body: unknown, authorize: () => Promise<any>, preview?: any) =>
  makePreviewPOST({ authorize, ...(preview ? { preview } : {}) })(
    new Request("http://x", { method: "POST", body: JSON.stringify(body) }))

test("CSV parser: quoted commas, escaped quotes, CRLF and BOM", () => {
  const csv = "\uFEFFfull_name,date_of_birth\r\n\"Doe, Jane\",2010-01-05\r\n\"O\"\"Neil, Bob\",2011-06-07\r\n"
  const p = parseCsv(csv)
  assert.equal(p.header.length, 2)
  assert.equal(p.rows.length, 2)
  assert.equal(p.rows[0].values.full_name, "Doe, Jane")
  assert.equal(p.rows[1].values.full_name, 'O"Neil, Bob')
  assert.equal(p.errors.length, 0)
})

test("CSV parser: deterministic diagnostics for malformed input", () => {
  assert.equal(parseCsv('full_name,date_of_birth\n"unterminated').errors[0].code, "UNTERMINATED_QUOTE")
  assert.equal(parseCsv("full_name,date_of_birth\nA,2010-01-01,extra").errors[0].code, "COLUMN_COUNT_MISMATCH")
  assert.equal(parseCsv("full_name,full_name\na,b").errors[0].code, "DUPLICATE_HEADER")
  assert.equal(parseCsv("").errors[0].code, "EMPTY_FILE")
  assert.equal(parseCsv("full_name,,date_of_birth\nA,x,2010-01-01").errors[0].code, "EMPTY_HEADER")
})

test("preview: valid rows, derived quarter and server-side provenance only", () => {
  const csv = `${HEADER}\nJane Doe,2010-01-05,POST_PHV,false,false,0\n`
  const r = previewImport(opts(csv))
  assert.equal(r.label, "PREVIEW_ONLY")
  assert.equal(r.writes, 0)
  assert.equal(r.counts.accepted, 1)
  assert.deepEqual(r.rows[0].derived?.birth_quarter, "Q1")
  assert.equal(r.rows[0].provenance?.club_id, CLUB)
  assert.equal(r.rows[0].provenance?.imported_at, null)
  assert.equal("imported_at" in r.season, true)
  assert.equal((r.season as any).imported_at, null)
})

test("preview: invalid rows rejected without silent coercion", () => {
  const bad = `${HEADER}\n,2010-01-01,ADULT,false,false,0\nJane,not-a-date,ADULT,false,false,0\nJane,2010-01-01,GOD,false,false,0\nJane,2010-01-01,ADULT,yes,false,0\n`
  const r = previewImport(opts(bad))
  assert.equal(r.counts.rejected, 4)
  assert.equal(r.counts.accepted, 0)
  assert.deepEqual(r.rows.map((x) => x.code), ["INVALID_FULL_NAME", "INVALID_DATE_OF_BIRTH", "INVALID_MATURITY_STAGE", "INVALID_BOOLEAN"])
})

test("preview: forbidden and unknown columns rejected without value echo", () => {
  const forbidden = `${HEADER},base_salary_monthly_enc\nJane,2010-01-01,ADULT,false,false,0,SECRETVALUE`
  const r = previewImport(opts(forbidden))
  assert.equal(r.rows[0].code, "FORBIDDEN_COLUMN")
  assert.equal(JSON.stringify(r).includes("SECRETVALUE"), false)
  const unknown = `${HEADER},mystery\nJane,2010-01-01,ADULT,false,false,0,x`
  assert.equal(previewImport(opts(unknown)).rows[0].code, "UNKNOWN_COLUMN")
})

test("preview: duplicate in file, existing duplicate and ambiguous identity quarantined", () => {
  const withId = "full_name,date_of_birth,source_player_id\nJane,2010-01-01,S1\nJane,2010-01-01,S1\nJane,2010-01-01,S2\n"
  const r = previewImport(opts(withId))
  assert.equal(r.counts.duplicateInFile, 1)
  const codes = r.rows.filter((x) => x.status === "QUARANTINED").map((x) => x.code)
  assert.ok(codes.includes("DUPLICATE_IN_FILE"))
  assert.ok(codes.includes("SOURCE_ID_CONFLICT"))
  assert.equal(r.counts.accepted, 0)
  const existing = previewImport(opts("full_name,date_of_birth,source_player_id\nJane,2010-01-01,S1\n",
    { existingNaturalKeys: [r.rows[0].naturalKey] }))
  assert.equal(existing.rows[0].code, "DUPLICATE_EXISTING")
})

test("preview: bounded size, row count, empty file and season validation", () => {
  assert.equal(previewImport(opts(HEADER)).counts.accepted, 0)
  assert.equal(previewImport(opts("x".repeat(W05_MAX_FILE_BYTES + 1))).rows[0].code, "FILE_TOO_LARGE")
  assert.equal(previewImport(opts(opts(`${HEADER}\n${"Jane,2010-01-01,ADULT,false,false,0\n".repeat(2001)}`).csvText)).rows[0].code, "TOO_MANY_ROWS")
  assert.equal(previewImport(opts(`${HEADER}\nJane,2010-01-01,ADULT,false,false,0\n`, { seasonLabel: "bad" })).rows[0].code, "INVALID_SEASON_LABEL")
})

test("preview: deterministic replay and tenant-scoped import id", () => {
  const csv = `${HEADER}\nJane,2010-01-01,ADULT,false,false,0\n`
  assert.equal(previewImport(opts(csv)).importId, previewImport(opts(csv)).importId)
  assert.notEqual(previewImport(opts(csv)).importId,
    previewImport(opts(csv, { clubId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" })).importId)
  assert.notEqual(previewImport(opts(csv)).importId,
    previewImport(opts(csv, { seasonLabel: "2027/2028" })).importId)
  assert.notEqual(previewImport(opts(csv)).importId,
    previewImport(opts(csv, { sourceLabel: "INPUT_MANUAL_KLUB" })).importId)
  assert.notEqual(previewImport(opts(csv)).importId,
    previewImport(opts(csv, { existingNaturalKeys: ["abc"] })).importId)
})

test("preview: diagnostics truncated after first 100 with explicit flag", () => {
  const many = `${HEADER}\n${"Bad,not-a-date,ADULT,false,false,0\n".repeat(105)}`
  const r = previewImport(opts(many))
  assert.equal(r.diagnostics.length, 100)
  assert.equal(r.diagnosticsTruncated, 5)
})

test("permissions: preview wider than commit; client club id never used", async () => {
  assert.equal(canPreview("SPORTING_DIRECTOR"), true)
  assert.equal(canPreview("CLUB_SECRETARY"), true)
  assert.equal(canCommit("SPORTING_DIRECTOR"), true)
  assert.equal(canCommit("FINANCE_CONTROLLER"), false)
  const seen: any[] = []
  const auth = async () => ({ ok: true as const, userId: "u", clubId: CLUB, role: "OWNER" })
  const res = await post({ csv: `${HEADER}\nJane,2010-01-01,ADULT,false,false,0\n`,
    seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD", club_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
    auth, (o: any) => { seen.push(o); return previewImport(o) })
  assert.equal(res.status, 200)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].clubId, CLUB)
  const body = await res.json()
  assert.equal(body.label, "PREVIEW_ONLY")
  assert.equal(body.writes, 0)
})

test("API: unauthorized and no-member do not run preview", async () => {
  const deny = async () => ({ ok: false as const, status: 403 as const, error: "akses ditolak", code: "FORBIDDEN" })
  let called = 0
  const res = await post({ csv: "", seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD" }, deny,
    () => { called++; return previewImport(opts("")) })
  assert.equal(res.status, 403)
  assert.equal(called, 0)
})
