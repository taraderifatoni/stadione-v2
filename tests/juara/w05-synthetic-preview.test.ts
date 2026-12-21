import test from "node:test"
import assert from "node:assert/strict"
import { parseCsv } from "../../src/lib/juara/w05/csv.ts"
import { createRevisionGuard } from "../../src/lib/juara/w05/request-revision.ts"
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
const codes = (r: ReturnType<typeof previewImport>) => r.rows.map((x) => x.code)

test("CSV parser: valid quoting, escaped quotes, CRLF, BOM and quoted newline", () => {
  const csv = '\uFEFFfull_name,date_of_birth\r\n"Doe, Jane",2010-01-05\r\n"O""Neil, Bob",2011-06-07\r\n"Multi\nLine",2012-02-02\r\n'
  const p = parseCsv(csv)
  assert.equal(p.rows.length, 3)
  assert.equal(p.rows[0].values.full_name, "Doe, Jane")
  assert.equal(p.rows[1].values.full_name, 'O"Neil, Bob')
  assert.equal(p.rows[2].values.full_name, "Multi\nLine")
  assert.equal(p.errors.length, 0)
})

test("CSV parser: strict field state and preserved error categories", () => {
  assert.equal(parseCsv('full_name,date_of_birth\nJo"hn,2000-01-01').errors[0].code, "STRAY_QUOTE")
  assert.equal(parseCsv('full_name,date_of_birth\n"John"x,2000-01-01').errors[0].code, "CHARS_AFTER_QUOTE")
  assert.equal(parseCsv('full_name,date_of_birth\n"unterminated').errors[0].code, "UNTERMINATED_QUOTE")
  assert.equal(parseCsv('full_name,date_of_birth\nA,2010-01-01,extra').errors[0].code, "COLUMN_COUNT_MISMATCH")
  assert.equal(parseCsv("full_name,,date_of_birth\nA,x,2010-01-01").errors[0].code, "EMPTY_HEADER")
  assert.equal(parseCsv("").errors[0].code, "EMPTY_FILE")
})

test("audit repro 1: source-id collision quarantines WHOLE group in either order", () => {
  const a = "full_name,date_of_birth,source_player_id\nAlice,2000-01-01,S1\nBob,2001-01-01,S1\n"
  const b = "full_name,date_of_birth,source_player_id\nBob,2001-01-01,S1\nAlice,2000-01-01,S1\n"
  for (const csv of [a, b]) {
    const r = previewImport(opts(csv))
    assert.equal(r.counts.accepted, 0)
    assert.equal(r.counts.quarantined, 2)
    assert.deepEqual([...new Set(codes(r))], ["SOURCE_ID_CONFLICT"])
  }
})

test("audit repro 1b: no-id same name+DOB and same-id/different-person both quarantine", () => {
  const noId = previewImport(opts("full_name,date_of_birth\nSame,2000-01-01\nSame,2000-01-01\n"))
  assert.equal(noId.counts.accepted, 0)
  assert.deepEqual([...new Set(codes(noId))], ["AMBIGUOUS_NAME_DOB"])
  const sameIdDiff = previewImport(opts("full_name,date_of_birth,source_player_id\nAlice,2000-01-01,S1\nAlice,2001-01-01,S1\n"))
  assert.equal(sameIdDiff.counts.accepted, 0)
  assert.deepEqual([...new Set(codes(sameIdDiff))], ["SOURCE_ID_CONFLICT"])
})

test("audit repro 1c: truly identical rows have explicit first-row policy", () => {
  const r = previewImport(opts("full_name,date_of_birth,source_player_id\nAlice,2000-01-01,S1\nAlice,2000-01-01,S1\n"))
  assert.equal(r.counts.accepted, 1)
  assert.equal(r.counts.duplicateInFile, 1)
  assert.deepEqual([...new Set(codes(r))].filter(Boolean), ["DUPLICATE_IN_FILE"])
})

test("audit repro 2: no silent quote or hex coercion", () => {
  const q = previewImport(opts(`full_name,date_of_birth\nJo"hn,2000-01-01\n`))
  assert.equal(q.counts.rejected, 1)
  assert.deepEqual(codes(q), ["STRAY_QUOTE"])
  const h = previewImport(opts(`${HEADER}\nJane,2010-01-01,ADULT,false,false,0x10\n`))
  assert.equal(h.counts.rejected, 1)
  assert.deepEqual(codes(h), ["INVALID_MARKET_VALUE"])
})

test("audit repro 3: truthful counts/diagnostics for empty and early errors", () => {
  for (const csv of ["", "   ", "x".repeat(W05_MAX_FILE_BYTES + 1)]) {
    const r = previewImport(opts(csv))
    assert.ok(r.counts.rejected >= 1)
    assert.equal(r.rows.length, r.counts.rejected)
    assert.equal(r.diagnostics.length, r.counts.rejected)
    assert.equal(r.diagnosticsTruncated, 0)
  }
  const empty = previewImport(opts(""))
  assert.equal(empty.rows[0].code, "EMPTY_FILE")
  assert.equal(empty.diagnostics[0].code, "EMPTY_FILE")
})

test("audit repro 3b: all logical records counted; diagnostics capped honestly", () => {
  const csv = `${HEADER}\n${"Bad,not-a-date,ADULT,false,false,0\n".repeat(105)}`
  const r = previewImport(opts(csv))
  assert.equal(r.counts.rejected, 105)
  assert.equal(r.diagnostics.length, 100)
  assert.equal(r.diagnosticsTruncated, 5)
  const capped = previewImport(opts(`${HEADER}\n${"Bad,date,ADULT,false,false,0\n".repeat(2001)}`))
  assert.equal(capped.rows[0].code, "TOO_MANY_ROWS")
})

test("preview: forbidden values never echoed and 14-column cap", () => {
  const r = previewImport(opts(`${HEADER},base_salary_monthly_enc\nJane,2010-01-01,ADULT,false,false,0,SECRETVALUE`))
  assert.equal(r.rows[0].code, "FORBIDDEN_COLUMN")
  assert.equal(JSON.stringify(r).includes("SECRETVALUE"), false)
  const wideHeader = "full_name,date_of_birth,source_player_id,birth_quarter,phv_maturity_stage,nationality,is_foreign_quota,primary_role,secondary_role,current_ability_grade,potential_ceiling_grade,academy_readiness_index,is_homegrown_epa,estimated_market_value,extra_col"
  const wide = previewImport(opts(`${wideHeader}\nJane,2010-01-01,S1,Q1,ADULT,ID,false,,,,,,false,0,x`))
  assert.equal(wide.rows[0].code, "TOO_MANY_COLUMNS")
})

test("preview: deterministic replay and explicitly synthetic context", () => {
  const csv = `${HEADER}\nJane,2010-01-01,ADULT,false,false,0\n`
  assert.equal(previewImport(opts(csv)).importId, previewImport(opts(csv)).importId)
  assert.notEqual(previewImport(opts(csv)).importId, previewImport(opts(csv, { seasonLabel: "2027/2028" })).importId)
  const r = previewImport(opts(csv, { existingNaturalKeys: ["abc"] }))
  assert.equal(r.context.season.source, "SYNTHETIC_UNVERIFIED")
  assert.equal(r.context.existingKeys.source, "CLIENT_SUPPLIED_UNVERIFIED")
  assert.equal(r.season.verified, false)
  assert.equal(r.note.includes("bukan bukti COMMIT_EXECUTED"), true)
})

test("permissions: preview wider than commit; client club id never used", async () => {
  assert.equal(canPreview("SPORTING_DIRECTOR"), true)
  assert.equal(canCommit("SPORTING_DIRECTOR"), true)
  assert.equal(canCommit("FINANCE_CONTROLLER"), false)
  const seen: any[] = []
  const auth = async () => ({ ok: true as const, userId: "u", clubId: CLUB, role: "OWNER" })
  const res = await post({ csv: `${HEADER}\nJane,2010-01-01,ADULT,false,false,0\n`,
    seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD", club_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
    auth, (o: any) => { seen.push(o); return previewImport(o) })
  assert.equal(res.status, 200)
  assert.equal(seen[0].clubId, CLUB)
})

test("audit repro 4: malformed envelopes return controlled 400, never throw", async () => {
  const auth = async () => ({ ok: true as const, userId: "u", clubId: CLUB, role: "OWNER" })
  for (const body of [null, [], 42, "text", { seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD" },
    { csv: "", seasonLabel: "2026/2027", sourceLabel: "UNKNOWN" },
    { csv: "", seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD", existingNaturalKeys: "nope" }]) {
    const res = await post(body, auth)
    assert.equal(res.status, 400)
    const b = await res.json()
    assert.ok(b.code)
  }
  const huge = await post({ csv: "", seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD",
    existingNaturalKeys: Array(20000).fill("x") }, auth)
  assert.equal(huge.status, 400)
  assert.equal((await huge.json()).code, "TOO_MANY_EXISTING_KEYS")
  const padded = await post({ csv: "", seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD",
    padding: "x".repeat(800 * 1024) }, auth)
  assert.equal(padded.status, 400)
  assert.equal((await padded.json()).code, "REQUEST_TOO_LARGE")
})

test("API: unauthorized/no-member do not run preview", async () => {
  const deny = async () => ({ ok: false as const, status: 403 as const, error: "akses ditolak", code: "FORBIDDEN" })
  let called = 0
  const res = await post({ csv: "", seasonLabel: "2026/2027", sourceLabel: "TEMPLATE_PRD" }, deny,
    () => { called++; return previewImport(opts("")) })
  assert.equal(res.status, 403)
  assert.equal(called, 0)
})

test("audit: overlapping identity components are permutation invariant", () => {
  const rows = ["Alice,2000-01-01,S1", "Alice,2000-01-01,S2", "Bob,2001-01-01,S2"]
  const perms: string[][] = []
  const permute = (arr: string[], prefix: string[]) => {
    if (arr.length === 0) { perms.push(prefix); return }
    arr.forEach((x, i) => permute([...arr.slice(0, i), ...arr.slice(i + 1)], [...prefix, x]))
  }
  permute(rows, [])
  const signature = (r: ReturnType<typeof previewImport>) => r.rows
    .map((x) => `${x.status}:${x.code ?? ""}:${String(x.data?.full_name ?? "")}:${String(x.data?.source_player_id ?? "")}`)
    .sort().join("|")
  const sigs = perms.map((p) => signature(previewImport(opts(`full_name,date_of_birth,source_player_id\n${p.join("\n")}\n`))))
  assert.equal(new Set(sigs).size, 1)
  assert.equal(sigs[0].includes("ACCEPTED:"), false)
  assert.equal(sigs[0].includes("SOURCE_ID_CONFLICT"), true)
})

test("audit: longer chains, cycles, duplicate-with-conflict and clean unrelated rows", () => {
  const chain = previewImport(opts(`full_name,date_of_birth,source_player_id\nA,2000-01-01,S1\nA,2000-01-01,S2\nB,2001-01-01,S2\nB,2001-01-01,S3\nC,2002-01-01,S3\nClean,1999-01-01,S99\n`))
  assert.equal(chain.counts.accepted, 1)
  assert.equal(chain.counts.quarantined, 5)
  const cycle = previewImport(opts(`full_name,date_of_birth,source_player_id\nA,2000-01-01,S1\nB,2001-01-01,S1\nB,2001-01-01,S2\nA,2000-01-01,S2\n`))
  assert.equal(cycle.counts.accepted, 0)
  assert.equal(cycle.counts.quarantined, 4)
  const dupConflict = previewImport(opts(`full_name,date_of_birth,source_player_id\nA,2000-01-01,S1\nA,2000-01-01,S1\nB,2001-01-01,S1\n`))
  assert.equal(dupConflict.counts.accepted, 0)
  assert.deepEqual([...new Set(codes(dupConflict))], ["SOURCE_ID_CONFLICT"])
})

test("audit: oversized stream is cancelled early without calling preview", async () => {
  let reads = 0
  let cancelled = false
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      reads++
      if (reads > 8) { controller.close(); return }
      controller.enqueue(new Uint8Array(262144).fill(120))
    },
    cancel() { cancelled = true },
  })
  const req = new Request("http://x", { method: "POST", body: stream, duplex: "half",
    headers: { "Content-Type": "application/json" } } as RequestInit & { duplex: "half" })
  let called = 0
  const auth = async () => ({ ok: true as const, userId: "u", clubId: CLUB, role: "OWNER" })
  const res = await makePreviewPOST({ authorize: auth,
    preview: () => { called++; return previewImport(opts("")) } })(req)
  assert.equal(res.status, 400)
  assert.equal((await res.json()).code, "REQUEST_TOO_LARGE")
  assert.equal(called, 0)
  assert.ok(reads < 9, `stream was fully consumed: ${reads}`)
  assert.equal(cancelled, true)
})

test("audit: declared oversized Content-Length is rejected before streaming", async () => {
  const auth = async () => ({ ok: true as const, userId: "u", clubId: CLUB, role: "OWNER" })
  const req = new Request("http://x", { method: "POST", body: "{}",
    headers: { "Content-Length": "2000000" } })
  const res = await makePreviewPOST({ authorize: auth })(req)
  assert.equal(res.status, 400)
  assert.equal((await res.json()).code, "REQUEST_TOO_LARGE")
})

test("controller: edit during in-flight preview invalidates the delayed response", async () => {
  const guard = createRevisionGuard()
  const a = guard.next()
  let resolveA: (v: string) => void = () => {}
  const pending = new Promise<string>((r) => { resolveA = r })
  // User edits CSV while request A is still pending.
  guard.invalidate()
  assert.equal(a.isCurrent(), false)
  const b = guard.next()
  resolveA("old-preview-A")
  const valueA = await pending
  assert.equal(a.isCurrent(), false)
  assert.equal(b.isCurrent(), true)
  // Only the current token may publish state.
  const published: string[] = []
  if (a.isCurrent()) published.push(valueA)
  if (b.isCurrent()) published.push("new-preview-B")
  assert.deepEqual(published, ["new-preview-B"])
})
