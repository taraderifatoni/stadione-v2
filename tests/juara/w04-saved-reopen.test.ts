import test from "node:test"
import assert from "node:assert/strict"
import { makeDetailGET } from "../../src/app/api/juara/v1/playbooks/[id]/route.ts"
import { makeSavedExportPOST } from "../../src/app/api/juara/v1/playbooks/[id]/export/route.ts"
import { currentClubContext, detailForRole, summaryFromSaved, type SavedSnapshot } from "../../src/lib/juara/saved-snapshot.ts"

const ID = "aaaaaaaa-0000-4000-8000-000000000001"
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
const snapshot: SavedSnapshot = {
  id: ID, clubId: "c1", versionName: "CHAMPION 1Y", horizonYears: 1,
  targetOutcome: "CHAMPION", tacticalDna: "HIGH_PRESSING", baseFormation: "4-3-3",
  philosophy: { star: 25, competitive: 45, academy: 30 },
  scrMax: 64, equity: 16_000_000_000, tacticalProfile: profile,
  createdAt: "2026-11-25T00:00:00Z",
}
const record = { snapshot, currentClub: currentClubContext("LIGA_2") }
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) })
const allow = (role: string, email = "owner.qa@juara.test") => async () =>
  ({ ok: true as const, userId: "u1", clubId: "c1", role, email })
const deny = (code = "NO_CLUB") => async () =>
  ({ ok: false as const, status: 403 as const, error: "akses ditolak", code })
const reader = async (clubId: string, id: string) => clubId === "c1" && id === ID ? record : null

test("saved detail: own ID returns persisted fields only (owner sees equity)", async () => {
  const res = await makeDetailGET({ authorize: allow("OWNER"), reader })(new Request("http://x"), ctx())
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.equal(body.snapshot.id, ID)
  assert.equal(body.snapshot.equity, 16_000_000_000)
  assert.equal(body.snapshot.source, "SAVED_SNAPSHOT")
  assert.equal("owner_equity_injection_enc" in body.snapshot, false)
  assert.equal("tactical_profile_enc" in body.snapshot, false)
  assert.equal("leagueTier" in body.snapshot, false)
  assert.equal(body.snapshot.createdAt, "2026-11-25T00:00:00Z")
  assert.equal(body.currentClubContext.label, "CURRENT_CLUB_CONTEXT")
  assert.equal(body.currentClubContext.leagueTier, "LIGA_2")
})

test("saved detail: SD receives no equity and no ciphertext", async () => {
  const res = await makeDetailGET({ authorize: allow("SPORTING_DIRECTOR", "sd.qa@juara.test"), reader })(
    new Request("http://x"), ctx())
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal("equity" in body.snapshot, false)
  assert.equal("owner_equity_injection_enc" in body.snapshot, false)
  assert.equal("tactical_profile_enc" in body.snapshot, false)
  assert.equal(JSON.stringify(body.snapshot).includes("16000000000"), false)
})

test("detail nested allowlist: injected extra keys never pass through verbatim", () => {
  const dirty: SavedSnapshot = { ...snapshot, tacticalProfile: {
    ...profile, equity: 16_000_000_000, unexpectedSecret: "x",
  } }
  const owner = detailForRole(dirty, "OWNER") as Record<string, unknown>
  const sd = detailForRole(dirty, "SPORTING_DIRECTOR") as Record<string, unknown>
  for (const detail of [owner, sd]) {
    const p = detail.tacticalProfile as Record<string, unknown>
    assert.equal("equity" in p, false)
    assert.equal("unexpectedSecret" in p, false)
    assert.equal("formation" in p, true)
  }
  assert.equal("equity" in sd, false)
  assert.equal("equity" in owner, true)
})

test("saved detail: foreign ID, invalid ID, nonmember and reader error fail closed", async () => {
  const foreign = await makeDetailGET({ authorize: allow("OWNER"), reader })(new Request("http://x"), ctx("bbbbbbbb-0000-4000-8000-000000000002"))
  assert.equal(foreign.status, 404)
  assert.equal((await foreign.json()).code, "SNAPSHOT_NOT_FOUND")
  const bad = await makeDetailGET({ authorize: allow("OWNER"), reader })(new Request("http://x"), ctx("not-a-uuid"))
  assert.equal(bad.status, 400)
  const noMember = await makeDetailGET({ authorize: deny("NO_CLUB"), reader })(new Request("http://x"), ctx())
  assert.equal(noMember.status, 403)
  assert.equal((await noMember.json()).code, "NO_CLUB")
  const boom = await makeDetailGET({ authorize: allow("OWNER"), reader: async () => { throw new Error("db") } })(
    new Request("http://x"), ctx())
  assert.equal(boom.status, 500)
})

test("saved export: summary from persisted snapshot, current club tier cannot alter it", async () => {
  const seen: any[] = []
  const meta = { downloader: "owner.qa@juara.test", role: "OWNER", timestamp: "fixed-now" }
  const post = makeSavedExportPOST({
    authorize: allow("OWNER", "owner.qa@juara.test"), reader,
    meta: () => meta, buildPdf: async (summary, m) => { seen.push({ summary, m }); return new Uint8Array([37, 80, 68, 70]) },
  })
  const r1 = await post(new Request("http://x", { method: "POST", body: JSON.stringify({ guardrails: { equity: 999, scrMax: 1 } }) }), ctx())
  const r2 = await post(new Request("http://x", { method: "POST", body: JSON.stringify({ guardrails: { equity: 1, scrMax: 99 } }) }), ctx())
  assert.equal(r1.status, 200)
  assert.equal(r2.status, 200)
  assert.equal(r1.headers.get("content-type"), "application/pdf")
  assert.equal(seen.length, 2)
  assert.deepEqual(seen[0].summary, seen[1].summary)
  assert.deepEqual(seen[0].m, meta)
  assert.equal(JSON.stringify(seen[0].summary).includes("equity"), false)
  assert.equal(seen[0].summary.scrThresholdPct, 64)
  // Changing the live club league must not change the stored-field summary.
  const a = summaryFromSaved(snapshot, "LIGA_2")
  const b = summaryFromSaved(snapshot, "LIGA_3")
  assert.deepEqual(a, b)
})

test("saved export: SD allowed with current identity, foreign/no-member denied", async () => {
  let sdSeen: any = null
  const sd = await makeSavedExportPOST({
    authorize: allow("SPORTING_DIRECTOR", "sd.qa@juara.test"), reader,
    meta: (a) => ({ downloader: String((a as any).email), role: "SPORTING_DIRECTOR", timestamp: "fixed" }),
    buildPdf: async (summary, m) => { sdSeen = { summary, m }; return new Uint8Array([37, 80, 68, 70]) },
  })(new Request("http://x", { method: "POST", body: "{}" }), ctx())
  assert.equal(sd.status, 200)
  assert.equal(sdSeen.m.downloader, "sd.qa@juara.test")
  assert.equal(JSON.stringify(sdSeen.summary).includes("16000000000"), false)
  const foreign = await makeSavedExportPOST({ authorize: allow("OWNER"), reader })(new Request("http://x", { method: "POST" }), ctx("bbbbbbbb-0000-4000-8000-000000000002"))
  assert.equal(foreign.status, 404)
  const noMember = await makeSavedExportPOST({ authorize: deny("NO_CLUB"), reader })(new Request("http://x", { method: "POST" }), ctx())
  assert.equal(noMember.status, 403)
})
