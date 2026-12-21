import test from "node:test"
import assert from "node:assert/strict"
import { makeSquadGET } from "../../src/app/api/juara/v1/clubs/squad/route.ts"

const CLUB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const FOREIGN = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const UUID_OK = "11111111-1111-4111-8111-111111111111"
const ok = (clubId = CLUB) => async () => ({ ok: true as const, userId: "u1", clubId, role: "OWNER" })
const denied = (code = "NO_CLUB") => async () =>
  ({ ok: false as const, status: 403 as const, error: "akses ditolak", code })

const row = (n: number, imported_at: unknown = "2026-11-25T00:00:00Z") => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  full_name: `Player ${n}`,
  date_of_birth: "2000-01-01",
  primary_role: "GK",
  secondary_role: null,
  current_ability_grade: "B",
  academy_readiness_index: 60,
  source_label: "TEMPLATE_PRD",
  source_row: n + 1,
  imported_at,
})

type Result = { data: unknown; error: { message?: string; code?: string } | null }
class FakeQuery {
  calls: Array<[string, ...unknown[]]> = []
  result: Result
  state: { queries: Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
  table: string
  constructor(result: Result, state: { queries: Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }, table: string) {
    this.result = result; this.state = state; this.table = table
  }
  select(c: string) { this.calls.push(["select", c]); return this }
  eq(c: string, v: unknown) { this.calls.push(["eq", c, v]); return this }
  not(c: string, op: string, v: unknown) { this.calls.push(["not", c, op, v]); return this }
  order(c: string, o: unknown) { this.calls.push(["order", c, o]); return this }
  limit(n: number) { this.calls.push(["limit", n]); return this }
  async maybeSingle() { return this.result }
  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null
  ) { return Promise.resolve(this.result).then(onfulfilled, onrejected) }
}
function fakeDb(players: Result, playbook: Result, state: { queries: Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }) {
  return {
    from(table: string) {
      const q = new FakeQuery(table === "juara_players" ? players : playbook, state, table)
      state.queries.push({ table, calls: q.calls })
      return q
    },
  }
}
const get = (deps: Parameters<typeof makeSquadGET>[0], url = "http://x/api/juara/v1/clubs/squad") =>
  makeSquadGET(deps)(new Request(url))
const playbook = { data: { target_sporting_outcome: "CHAMPION", horizon_years: 1 }, error: null }
const players = (data: unknown, error: Result["error"] = null): Result => ({ data, error })

test("actual handler: own tenant positive, club from membership, exact DTO allowlist", async () => {
  const state = { queries: [] as Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
  const res = await get({ authorize: ok(), db: fakeDb(players([row(1)]), playbook, state) },
    `http://x/api/juara/v1/clubs/squad?club_id=${FOREIGN}&role=GK`)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.equal(body.season.clubId, CLUB)
  assert.equal(body.targetSource, "SAVED_PLAYBOOK")
  assert.equal(body.truncated, false)
  assert.equal(body.limit, 2000)
  assert.deepEqual(body.filters.role, "GK")
  const q = state.queries.find((x) => x.table === "juara_players")!
  assert.ok(q.calls.some((c) => c[0] === "eq" && c[1] === "club_id" && c[2] === CLUB))
  assert.ok(q.calls.some((c) => c[0] === "not" && c[1] === "imported_at" && c[2] === "is" && c[3] === null))
  assert.ok(q.calls.some((c) => c[0] === "limit" && c[1] === 2001))
  const text = JSON.stringify(body).toLowerCase()
  for (const f of ["_enc", "salary", "gaji", "equity", "pnl", "contract"]) assert.equal(text.includes(f), false)
})

test("actual handler: no-member denial performs ZERO data query", async () => {
  const state = { queries: [] as Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
  const res = await get({ authorize: denied("NO_CLUB"), db: fakeDb(players([row(1)]), playbook, state) })
  assert.equal(res.status, 403)
  assert.equal((await res.json()).code, "NO_CLUB")
  assert.equal(state.queries.length, 0)
})

test("actual handler: player read error and malformed row fail closed", async () => {
  const state = { queries: [] as Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
  const e = await get({ authorize: ok(), db: fakeDb(players(null, { message: "db down" }), playbook, state) })
  assert.equal(e.status, 500)
  assert.equal((await e.json()).code, "SQUAD_UNAVAILABLE")
  const m = await get({ authorize: ok(), db: fakeDb(players([row(1, null)]), playbook, state) })
  assert.equal(m.status, 500)
  assert.equal((await m.json()).code, "SQUAD_INVALID")
})

test("actual handler: playbook read error fails closed", async () => {
  const state = { queries: [] as Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
  const badPb = { data: null, error: { message: "pb down" } }
  const res = await get({ authorize: ok(), db: fakeDb(players([row(1)]), badPb, state) })
  assert.equal(res.status, 500)
  assert.equal((await res.json()).code, "SQUAD_UNAVAILABLE")
})

test("actual handler: exact 2000 vs 2001 truncation with limit+1", async () => {
  for (const [count, expected] of [[2000, false], [2001, true]] as const) {
    const state = { queries: [] as Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
    const res = await get({ authorize: ok(), db: fakeDb(players(Array.from({ length: count }, (_, i) => row(i + 1))), playbook, state) })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.truncated, expected)
    assert.equal(body.headcount, 2000)
    const q = state.queries.find((x) => x.table === "juara_players")!
    assert.ok(q.calls.some((c) => c[0] === "limit" && c[1] === 2001))
  }
})

test("actual handler: empty roster is distinct from error", async () => {
  const state = { queries: [] as Array<{ table: string; calls: Array<[string, ...unknown[]]> }> }
  const empty = await get({ authorize: ok(), db: fakeDb(players([]), playbook, state) })
  assert.equal(empty.status, 200)
  const body = await empty.json()
  assert.equal(body.headcount, 0)
  assert.equal(body.truncated, false)
  assert.equal(body.sourceNote.includes("preview tidak masuk roster"), true)
  const err = await get({ authorize: ok(), db: fakeDb(players("not-array" as unknown), playbook, state) })
  assert.equal(err.status, 500)
  assert.equal((await err.json()).code, "SQUAD_UNAVAILABLE")
})
