import test from "node:test"
import assert from "node:assert/strict"
import { mapDecodedSavedRow, type DecodedSavedInput } from "../../src/lib/juara/saved-reader.ts"
import { projectTacticalProfile } from "../../src/lib/juara/saved-schema.ts"
import { detailForRole } from "../../src/lib/juara/saved-snapshot.ts"

const ID = "cccccccc-0000-4000-8000-000000000001"
const CLUB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const profile = {
  formation: "4-3-3", formationSource: "MANUAL", formationInPossession: "4-3-3",
  formationOutOfPossession: "4-2-3-1", fmPreset: "Gegenpress", dnaLabel: "Gegenpress",
  dnaDescription: "Tekanan tinggi", mentality: "POSITIVE", tempo: "HIGH", pressing: "VERY_HIGH",
  defensiveLine: "HIGH", width: "WIDE", passingStyle: "MIXED",
  phaseModel: {
    inPossession: "a", attackingTransition: "b", outOfPossession: "c",
    defensiveTransition: "d", recruitment: "e", source: "Rasionalisasi PM (kualitatif)",
  },
}
function fixture(overrides: Partial<DecodedSavedInput> = {}): DecodedSavedInput & { expectedClubId: string } {
  return {
    expectedClubId: CLUB,
    club: { league_tier: "LIGA_2" },
    equityText: "16000000000",
    profileText: JSON.stringify(profile),
    row: {
      id: ID, club_id: CLUB, version_name: "CHAMPION 1Y", horizon_years: 1,
      target_sporting_outcome: "CHAMPION", tactical_dna_type: "HIGH_PRESSING", base_formation: "4-3-3",
      philosophy_star_pct: 25, philosophy_prime_pct: 45, philosophy_academy_pct: 30,
      scr_max_threshold_pct: 64, owner_equity_injection_enc: "x", tactical_profile_enc: "y",
      created_at: "2026-11-25T00:00:00Z",
    },
    ...overrides,
  }
}

test("real mapping: valid decoded row returns persisted snapshot plus segregated live context", () => {
  const rec = mapDecodedSavedRow(fixture())
  assert.ok(rec)
  assert.equal(rec.snapshot.id, ID)
  assert.equal(rec.snapshot.equity, 16_000_000_000)
  assert.equal("leagueTier" in rec.snapshot, false)
  assert.equal(rec.currentClub.label, "CURRENT_CLUB_CONTEXT")
  assert.equal(rec.currentClub.leagueTier, "LIGA_2")
  assert.equal(projectTacticalProfile(rec.snapshot.tacticalProfile) !== null, true)
  const owner = detailForRole(rec.snapshot, "OWNER") as Record<string, unknown>
  const p = owner.tacticalProfile as Record<string, unknown>
  assert.equal(Object.keys(p).length, Object.keys(profile).length)
})

test("real mapping: nested equity/extra key, array and malformed shapes fail closed", () => {
  assert.equal(mapDecodedSavedRow(fixture({ profileText: JSON.stringify({ ...profile, equity: 16000000000, unexpectedSecret: "x" }) })), null)
  assert.equal(mapDecodedSavedRow(fixture({ profileText: JSON.stringify([profile]) })), null)
  assert.equal(mapDecodedSavedRow(fixture({ profileText: "{not json" })), null)
  assert.equal(mapDecodedSavedRow(fixture({ profileText: JSON.stringify({ ...profile, mentality: "GOD" }) })), null)
  assert.equal(mapDecodedSavedRow(fixture({ profileText: JSON.stringify({ ...profile, phaseModel: [] }) })), null)
  assert.equal(mapDecodedSavedRow(fixture({ equityText: "not-a-number" })), null)
  assert.equal(mapDecodedSavedRow(fixture({ equityText: "0" })), null)
})

test("real mapping: malformed row scalars and extra row keys fail closed", () => {
  const badHorizon = fixture(); badHorizon.row = { ...badHorizon.row, horizon_years: 2 }
  assert.equal(mapDecodedSavedRow(badHorizon), null)
  const badSum = fixture(); badSum.row = { ...badSum.row, philosophy_academy_pct: 31 }
  assert.equal(mapDecodedSavedRow(badSum), null)
  const badScr = fixture(); badScr.row = { ...badScr.row, scr_max_threshold_pct: 1 }
  assert.equal(mapDecodedSavedRow(badScr), null)
  const badId = fixture(); badId.row = { ...badId.row, id: "not-a-uuid" }
  assert.equal(mapDecodedSavedRow(badId), null)
  const extra = fixture(); extra.row = { ...extra.row, injected: "x" } as typeof extra.row
  assert.equal(mapDecodedSavedRow(extra), null)
})

test("real mapping: cross-tenant row fails closed even if decrypt succeeds", () => {
  const foreign = fixture()
  foreign.expectedClubId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
  assert.equal(mapDecodedSavedRow(foreign), null)
})

test("nested allowlist: detail never emits nested equity or unexpectedSecret from a decoded profile", () => {
  const rec = mapDecodedSavedRow(fixture())
  assert.ok(rec)
  const dirty = { ...rec.snapshot, tacticalProfile: { ...profile, equity: 16000000000, unexpectedSecret: "x" } }
  const sd = detailForRole(dirty, "SPORTING_DIRECTOR") as Record<string, unknown>
  const p = sd.tacticalProfile as Record<string, unknown>
  assert.equal("equity" in p, false)
  assert.equal("unexpectedSecret" in p, false)
  assert.equal("equity" in sd, false)
  assert.equal(JSON.stringify(sd).includes("16000000000"), false)
})
