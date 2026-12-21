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

const NOW = new Date("2026-11-25T00:00:00Z")
const at = (i: number, patch: Partial<SquadPlayer>): SquadPlayer => ({ ...player(i), ...patch })
const viewOpts = { horizonYears: 1 as const, target: "CHAMPION_1Y" as const, now: NOW }

test("young best starter displaces lower-ARI adult; known role survives depth; UNGROUPED is genuine", () => {
  const adults = [99, 98, 97, 96].map((ari, i) => at(i + 1, {
    primary_role: "GK", secondary_role: null,
    date_of_birth: "1990-01-01", academy_readiness_index: ari,
  }))
  const young = at(5, { primary_role: "GK", secondary_role: null, date_of_birth: "2007-01-01", academy_readiness_index: 100 })
  const unknown = at(6, { primary_role: "UNKNOWN_ROLE", secondary_role: null })
  const view = buildSquadView([...adults, young, unknown], viewOpts)

  assert.equal(view.headcount, 6)
  assert.equal(view.ungrouped, 1)
  assert.equal(view.coverageSlots, 33)

  const gk = view.roleGroups.filter((g) => g.role === "GK")
  assert.equal(gk.find((g) => g.depth === "STARTER")?.playerId, young.id)
  assert.equal(gk.find((g) => g.depth === "BACKUP")?.playerId, adults[0].id)
  // The only under21 candidate was already used as STARTER, so U21 is a gap.
  assert.equal(gk.find((g) => g.depth === "U21_SHADOW")?.playerId, null)
  assert.ok(view.gaps.some((g) => g.role === "GK" && g.depth === "U21_SHADOW"))

  const assignedIds = gk.map((g) => g.playerId).filter((id): id is string => id !== null)
  assert.equal(new Set(assignedIds).size, assignedIds.length)
  assert.ok(assignedIds.every((id) => [...adults.map((p) => p.id), young.id].includes(id)))

  const fourth = view.rows.find((r) => r.id === adults[3].id)!
  assert.equal(fourth.role, "GK")
  assert.equal(fourth.depth, null)
  const missing = view.rows.find((r) => r.id === unknown.id)!
  assert.equal(missing.role, "UNGROUPED")
  assert.equal(missing.depth, null)
  assert.ok(fourth.fit.includes("Heuristik turunan"))
  assert.ok(fourth.fit.includes("bukan penilaian kecocokan authoritative"))
})

test("adults never occupy U21_SHADOW; no eligible unused player means a gap", () => {
  const adults = [99, 98, 97].map((ari, i) => at(i + 1, {
    primary_role: "GK", secondary_role: null,
    date_of_birth: "1990-01-01", academy_readiness_index: ari,
  }))
  const view = buildSquadView(adults, viewOpts)
  const u21 = view.roleGroups.filter((g) => g.role === "GK" && g.depth === "U21_SHADOW")
  assert.equal(u21.length, 1)
  assert.equal(u21[0].playerId, null)
  assert.ok(view.gaps.some((g) => g.role === "GK" && g.depth === "U21_SHADOW"))
  assert.ok(view.rows.filter((r) => r.role === "GK").every((r) => r.depth !== "U21_SHADOW"))
  assert.equal(view.ageAssumption.rule, "STRICT_UNDER_21")
  assert.equal(view.ageAssumption.asOf, NOW.toISOString())
})

test("young-only roster fills senior slots first and leaves U21 as a gap", () => {
  const young = [90, 80].map((ari, i) => at(i + 1, {
    primary_role: "GK", secondary_role: null,
    date_of_birth: "2007-01-01", academy_readiness_index: ari,
  }))
  const view = buildSquadView(young, viewOpts)
  const gk = view.roleGroups.filter((g) => g.role === "GK")
  assert.equal(gk.find((g) => g.depth === "STARTER")?.playerId, young[0].id)
  assert.equal(gk.find((g) => g.depth === "BACKUP")?.playerId, young[1].id)
  assert.equal(gk.find((g) => g.depth === "U21_SHADOW")?.playerId, null)
  assert.ok(view.gaps.some((g) => g.role === "GK" && g.depth === "U21_SHADOW"))
})

test("remaining eligible under21 fills U21 after senior allocation; no double allocation", () => {
  const bestYoung = at(1, { primary_role: "GK", date_of_birth: "2007-01-01", academy_readiness_index: 100 })
  const senior = at(2, { primary_role: "GK", date_of_birth: "1990-01-01", academy_readiness_index: 90 })
  const reserveYoung = at(3, { primary_role: "GK", date_of_birth: "2008-01-01", academy_readiness_index: 80 })
  const view = buildSquadView([reserveYoung, senior, bestYoung], viewOpts)
  const gk = view.roleGroups.filter((g) => g.role === "GK")
  assert.equal(gk.find((g) => g.depth === "STARTER")?.playerId, bestYoung.id)
  assert.equal(gk.find((g) => g.depth === "BACKUP")?.playerId, senior.id)
  assert.equal(gk.find((g) => g.depth === "U21_SHADOW")?.playerId, reserveYoung.id)

  const assigned = view.roleGroups.map((g) => g.playerId).filter((id): id is string => id !== null)
  assert.equal(new Set(assigned).size, assigned.length)
  assert.equal(view.headcount, 3)
  assert.ok(view.rows.every((r) => r.role === "GK"))
})

test("strict boundary: age 21 and 20 are both senior-pool candidates; labels stay exact", () => {
  const at21 = at(1, { primary_role: "GK", secondary_role: null, date_of_birth: "2005-11-25", academy_readiness_index: 90 })
  const at20 = at(2, { primary_role: "GK", secondary_role: null, date_of_birth: "2005-11-26", academy_readiness_index: 80 })
  const view = buildSquadView([at21, at20], viewOpts)
  const gk = view.roleGroups.filter((g) => g.role === "GK")
  assert.equal(gk.find((g) => g.depth === "STARTER")?.playerId, at21.id)
  assert.equal(gk.find((g) => g.depth === "BACKUP")?.playerId, at20.id)
  // age20 is under21 but already used as BACKUP, so no unused U21 candidate remains.
  assert.equal(gk.find((g) => g.depth === "U21_SHADOW")?.playerId, null)
  assert.ok(view.gaps.some((g) => g.role === "GK" && g.depth === "U21_SHADOW"))
  assert.ok(view.rows.find((r) => r.id === at21.id)!.fit.includes("21 (17-21)"))
  assert.ok(view.rows.find((r) => r.id === at20.id)!.fit.includes("20 (17-21)"))
})

test("age bracket bounds: below17/above33 never mislabelled", () => {
  const cases = [
    [1, "2009-11-26", "16 (below17)"],
    [2, "2009-11-25", "17 (17-21)"],
    [3, "1996-11-26", "29 (25-29)"],
    [4, "1996-11-25", "30 (30-33)"],
    [5, "1992-11-26", "33 (30-33)"],
    [6, "1992-11-25", "34 (above33)"],
  ] as const
  const players = cases.map(([i, dob]) => at(i, {
    primary_role: "ST", secondary_role: null, date_of_birth: dob,
  }))
  const view = buildSquadView(players, viewOpts)
  cases.forEach(([i, , expected]) => {
    const row = view.rows.find((r) => r.id === at(i, {}).id)!
    assert.ok(row.fit.includes(expected), `expected ${expected} in ${row.fit}`)
  })
})

