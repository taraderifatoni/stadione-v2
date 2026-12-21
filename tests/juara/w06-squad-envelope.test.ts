import test from "node:test"
import assert from "node:assert/strict"
import { isSquadEnvelope, createSquadController, type SquadEnvelope, type SquadState } from "../../src/lib/juara/w06/response.ts"
import { createRevisionGuard } from "../../src/lib/juara/w05/request-revision.ts"

const row = {
  id: "11111111-1111-4111-8111-111111111111", full_name: "A", date_of_birth: "2000-01-01",
  primary_role: "GK", secondary_role: null, current_ability_grade: "B",
  academy_readiness_index: 60, source_label: "TEMPLATE_PRD", source_row: 2,
  imported_at: "2026-11-25T00:00:00Z", role: "GK", depth: "STARTER", fit: "heuristik",
}
const valid = (): SquadEnvelope => ({
  label: "READ_ONLY", headcount: 1, coverageSlots: 33,
  roleGroups: [{ role: "GK", depth: "STARTER", playerId: row.id, playerName: "A" }],
  gaps: [{ role: "GK", depth: "BACKUP" }], ungrouped: 0,
  ageMatrix: [{ bracket: "17-21", percent: 25, slots: 7 }],
  gradeQuota: { A: [6, 8], B: [11, 13], C: [6, 8] },
  rows: [row],
  filters: { role: "ALL", depth: "ALL", source: "ALL" },
  season: { source: "W05_COMMITTED_ROWS_UNVERIFIED_SEASON", verified: false, clubId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  targetSource: "SAVED_PLAYBOOK", sourceNote: "preview tidak masuk roster",
  truncated: false, ageAssumption: "ARI/urutan sebagai heuristik",
})
const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(valid()))
const response = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response
function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
function harness(fetchImpl: typeof fetch) {
  const state: SquadState = { view: null, error: null, loading: false, role: "ALL", depth: "ALL", source: "ALL", selected: "" }
  const controller = createSquadController({
    guard: createRevisionGuard(), fetchImpl,
    apply: (p) => { Object.assign(state, p) },
  })
  return { state, controller }
}

test("validator accepts complete production envelope and nullable row fields", () => {
  assert.equal(isSquadEnvelope(valid()), true)
  const v = valid()
  v.rows = [{ ...row, primary_role: null, secondary_role: null, current_ability_grade: null,
    academy_readiness_index: null, source_label: null, source_row: null, imported_at: null, depth: null }]
  assert.equal(isSquadEnvelope(v), true)
})

test("validator rejects every consumed field when malformed", () => {
  const bad: Array<[string, (o: Record<string, unknown>) => void]> = [
    ["label", (o) => { o.label = "OTHER" }],
    ["headcount", (o) => { o.headcount = "1" }],
    ["coverageSlots", (o) => { o.coverageSlots = null }],
    ["roleGroups", (o) => { o.roleGroups = [{ role: "GK", depth: "NOPE", playerId: null, playerName: null }] }],
    ["gaps", (o) => { o.gaps = [{ role: 1, depth: "STARTER" }] }],
    ["ungrouped", (o) => { o.ungrouped = -1 }],
    ["ageMatrix", (o) => { o.ageMatrix = [{ bracket: "17-21", percent: "25", slots: 7 }] }],
    ["gradeQuota", (o) => { o.gradeQuota = { A: [6], B: [11, 13], C: [6, 8] } }],
    ["rows", (o) => { o.rows = [{ ...row, imported_at: null, primary_role: 7 }] }],
    ["filters", (o) => { o.filters = { role: 1, depth: "ALL", source: "ALL" } }],
    ["season", (o) => { o.season = { source: "x", clubId: "c", verified: "false" } }],
    ["sourceNote", (o) => { o.sourceNote = undefined }],
    ["truncated", (o) => { o.truncated = "false" }],
    ["ageAssumption", (o) => { o.ageAssumption = 42 }],
  ]
  for (const [name, mutate] of bad) {
    const o = clone(); mutate(o)
    assert.equal(isSquadEnvelope(o), false, name)
  }
  assert.equal(isSquadEnvelope({ rows: [], headcount: 0 }), false)
})

test("controller success envelope through actual load path", async () => {
  const f = (async () => response(200, valid())) as unknown as typeof fetch
  const { state, controller } = harness(f)
  await controller.load("?role=GK&depth=STARTER&source=TEMPLATE_PRD&player=" + row.id)
  assert.equal(state.error, null)
  assert.equal(state.loading, false)
  assert.ok(state.view)
  assert.equal(state.view?.headcount, 1)
  assert.equal(state.role, "GK"); assert.equal(state.selected, row.id)
})

test("controller controlled unavailable state on malformed HTTP200 envelope", async () => {
  const f = (async () => response(200, { rows: [], headcount: 0 })) as unknown as typeof fetch
  const { state, controller } = harness(f)
  await controller.load("")
  assert.equal(state.view, null)
  assert.equal(state.loading, false)
  assert.match(state.error ?? "", /tidak dapat dimuat/)
})

test("delayed A then B success: stale A cannot republish or overwrite B", async () => {
  const a = deferred<Response>(), b = deferred<Response>()
  let n = 0
  const f = (() => (n++ === 0 ? a.promise : b.promise)) as unknown as typeof fetch
  const { state, controller } = harness(f)
  const pa = controller.load("?role=GK")
  const pb = controller.load("?role=ST")
  const vB = valid(); vB.filters.role = "ST"; vB.rows = [{ ...row, role: "ST" }]
  b.resolve(response(200, vB)); await pb
  assert.equal(state.view?.filters.role, "ST")
  a.resolve(response(200, valid())); await pa
  assert.equal(state.view?.filters.role, "ST", "stale A must not overwrite B")
  assert.equal(state.error, null)
  assert.equal(state.loading, false)
})

test("stale A error and finally cannot overwrite B or clear B loading", async () => {
  const a = deferred<Response>(), b = deferred<Response>()
  let n = 0
  const f = (() => (n++ === 0 ? a.promise : b.promise)) as unknown as typeof fetch
  const { state, controller } = harness(f)
  const pa = controller.load("?role=GK")
  const pb = controller.load("?role=ST")
  a.reject(new Error("stale failure")); await pa
  assert.equal(state.loading, true, "A finally must not clear B loading")
  assert.equal(state.error, null, "A error must not overwrite B")
  const vB = valid(); vB.filters.role = "ST"
  b.resolve(response(200, vB)); await pb
  assert.equal(state.loading, false)
  assert.equal(state.view?.filters.role, "ST")
})
