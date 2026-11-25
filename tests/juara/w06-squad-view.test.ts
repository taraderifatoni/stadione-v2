import test from "node:test"
import assert from "node:assert/strict"
import { buildSquadView, COVERAGE_ROLES, DEPTHS, type SquadPlayer } from "../../src/lib/juara/w06/squad-view.ts"

const roles = [...COVERAGE_ROLES]
const player = (i: number): SquadPlayer => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  full_name: `Player ${i}`, date_of_birth: "2000-01-01",
  primary_role: roles[i % roles.length], secondary_role: null,
  current_ability_grade: "B", academy_readiness_index: 60 + (i % 10),
  source_label: i % 2 ? "TEMPLATE_PRD" : "INPUT_MANUAL_KLUB",
  source_row: i + 2, imported_at: "2026-11-25T00:00:00Z",
})

test("27 unique IDs counted once; 33 coverage slots and explicit gaps", () => {
  const roster = Array.from({ length: 27 }, (_, i) => player(i + 1))
  const view = buildSquadView([...roster, roster[0], { ...roster[1] }],
    { horizonYears: 1, target: "CHAMPION_1Y" })
  assert.equal(view.headcount, 27)
  assert.equal(view.coverageSlots, 33)
  assert.equal(view.roleGroups.length, 33)
  assert.ok(view.gaps.length >= 33 - 27)
  assert.equal(view.label, "READ_ONLY")
})

test("coverage reuses a player but headcount never double-counts", () => {
  const roster = [player(1), { ...player(1), id: "00000000-0000-4000-8000-000000000002", full_name: "Twin" }]
  const view = buildSquadView(roster, { horizonYears: 1, target: "CHAMPION_1Y" })
  assert.equal(view.headcount, 2)
  assert.equal(view.roleGroups.filter((g) => g.playerId).length, 2)
})

test("filters preserve role/depth/source without mutating data", () => {
  const roster = Array.from({ length: 27 }, (_, i) => player(i + 1))
  const all = buildSquadView(roster, { horizonYears: 1, target: "CHAMPION_1Y" })
  const filtered = buildSquadView(roster, { horizonYears: 1, target: "CHAMPION_1Y",
    filters: { role: "GK", depth: "ALL", source: "TEMPLATE_PRD" } })
  assert.equal(all.headcount, filtered.headcount)
  assert.equal(filtered.filters.role, "GK")
  assert.ok(filtered.rows.every((r) => r.role === "GK" && r.source_label === "TEMPLATE_PRD"))
})

test("age matrix and grade quota derive from saved target, no salary fields", () => {
  const view = buildSquadView(Array.from({ length: 27 }, (_, i) => player(i + 1)),
    { horizonYears: 1, target: "CHAMPION_1Y" })
  assert.deepEqual(view.ageMatrix.map((b) => b.slots), [7, 7, 11, 2])
  assert.deepEqual(view.gradeQuota, { A: [6, 8], B: [11, 13], C: [6, 8] })
  const text = JSON.stringify(view).toLowerCase()
  for (const forbidden of ["salary", "gaji", "equity", "pnl", "contract", "_enc"]) {
    assert.equal(text.includes(forbidden), false)
  }
})

test("API row validator: malformed/preview/missing fields fail closed", async () => {
  const { validPlayer } = await import("../../src/app/api/juara/v1/clubs/squad/route.ts")
  const base = { ...player(1) }
  assert.equal(validPlayer(base), true)
  for (const bad of [null, [], {}, { ...base, id: "bad" }, { ...base, imported_at: null },
    { ...base, primary_role: 1 }, { ...base, academy_readiness_index: "60" },
    { ...base, full_name: "" }]) {
    assert.equal(validPlayer(bad), false)
  }
})
