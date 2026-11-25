import test from "node:test"
import assert from "node:assert/strict"
import { makeGeneratePOST } from "../../src/app/api/juara/v1/playbooks/generate/route.ts"
import { makeExportPOST } from "../../src/app/api/juara/v1/playbooks/export/route.ts"
import { can } from "../../src/lib/juara/capabilities.ts"
import { assertNoEquity, exportHeaders, exportMetadata } from "../../src/lib/juara/export-meta.ts"
import { identityFooterLines } from "../../src/lib/juara/pdf.ts"
import { generatePlaybookSummary } from "../../src/lib/juara/playbook.ts"
import { playbookGenerateSchema } from "../../src/lib/juara/validation.ts"

const payload = (equity = 15_000_000_000) => ({
  leagueTier: "LIGA_2", horizonYears: 1, targetOutcome: "CHAMPION",
  tacticalDna: "HIGH_PRESSING", formationMode: "MANUAL", baseFormation: "4-3-3",
  philosophy: { star: 25, competitive: 45, academy: 30 },
  guardrails: { equity, scrMax: 65 },
})
const req = (body: unknown = payload()) => new Request("http://localhost/route", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
})
const allow = (role: string, email = "owner.qa@juara.test") => async () =>
  ({ ok: true as const, userId: "u1", clubId: "c1", role, email })
const deny = (status: 401 | 403 | 500, code = "FORBIDDEN") => async () =>
  ({ ok: false as const, status, error: "akses ditolak", code })
const roleAuth = (capability: "playbook.create" | "export.standard", role: string, email = "owner.qa@juara.test") =>
  async () => can(capability, role as never)
    ? ({ ok: true as const, userId: "u1", clubId: "c1", role, email })
    : ({ ok: false as const, status: 403 as const, error: "akses ditolak", code: "FORBIDDEN" })

test("role matrix: generate OWNER/CEO/SD only; export OWNER/CEO/SD/FIN only", () => {
  for (const r of ["OWNER", "CEO", "SPORTING_DIRECTOR"]) assert.equal(can("playbook.create", r as never), true)
  for (const r of ["FINANCE_CONTROLLER", "HEAD_COACH", "CLUB_SECRETARY"]) assert.equal(can("playbook.create", r as never), false)
  for (const r of ["OWNER", "CEO", "SPORTING_DIRECTOR", "FINANCE_CONTROLLER"]) assert.equal(can("export.standard", r as never), true)
  for (const r of ["HEAD_COACH", "CLUB_SECRETARY"]) assert.equal(can("export.standard", r as never), false)
})

test("generate route: permitted roles return role-safe summary; denied roles never generate", async () => {
  for (const role of ["OWNER", "CEO", "SPORTING_DIRECTOR"]) {
    const res = await makeGeneratePOST({
      authorize: roleAuth("playbook.create", role),
      resolveSavedEquity: async () => 77_000_000_000,
    })(req())
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(JSON.stringify(body).includes("equity"), false)
    assert.equal(body.scrStatus, "MENUNGGU_ENGINE")
  }
  for (const [status, auth] of [[403, deny(403)], [401, deny(401, "UNAUTHENTICATED")], [403, deny(403, "NO_CLUB")]] as const) {
    const res = await makeGeneratePOST({ authorize: auth })(req())
    assert.equal(res.status, status)
    assert.equal((await res.json()).success, undefined)
  }
})

test("export route: real PDF magic, hardened MIME headers, identity-derived metadata", async () => {
  let seen: any = null
  const res = await makeExportPOST({
    authorize: roleAuth("export.standard", "SPORTING_DIRECTOR", "sd.qa@juara.test"),
    resolveSavedEquity: async () => 18_000_000_000,
    meta: (a) => { seen = a; return exportMetadata({ id: "u1", email: "sd.qa@juara.test" }, "SPORTING_DIRECTOR", new Date("2026-11-25T00:00:00Z")) },
  })(req())
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("content-type"), "application/pdf")
  assert.equal(res.headers.get("content-disposition"), 'attachment; filename="juara-playbook.pdf"')
  assert.equal(res.headers.get("x-content-type-options"), "nosniff")
  const bytes = new Uint8Array(await res.arrayBuffer())
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-")
  assert.equal(seen.ok, true)
  assert.equal(seen.email, "sd.qa@juara.test")
})

test("export route: denied roles return no PDF payload", async () => {
  for (const role of ["HEAD_COACH", "CLUB_SECRETARY"]) {
    const res = await makeExportPOST({ authorize: roleAuth("export.standard", role) })(req())
    assert.equal(res.status, 403)
    assert.match(res.headers.get("content-type") || "", /application\/json/)
  }
  const noClub = await makeExportPOST({ authorize: deny(403, "NO_CLUB") })(req())
  assert.equal((await noClub.json()).code, "NO_CLUB")
})

test("equity is input-only: different Owner equity does not change summary or export evidence", async () => {
  const a = generatePlaybookSchemaSafe(payload(15_000_000_000))
  const b = generatePlaybookSchemaSafe(payload(99_000_000_000))
  const sa = generatePlaybookSummary(a)
  const sb = generatePlaybookSummary(b)
  assert.deepEqual(sa, sb)
  assert.doesNotThrow(() => assertNoEquity(sa))
  assert.throws(() => assertNoEquity({ ...sa, ownerEquity: 1 }), /EQUITY_LEAK/)
  const seen: any[] = []
  for (const equity of [15_000_000_000, 99_000_000_000]) {
    await makeExportPOST({
      authorize: allow("OWNER", "owner.qa@juara.test"),
      meta: () => ({ downloader: "owner.qa@juara.test", role: "OWNER", timestamp: "fixed" }),
      buildPdf: async (summary, meta) => { seen.push({ summary, meta }); return new Uint8Array([37, 80, 68, 70]) },
    })(req(payload(equity)))
  }
  assert.equal(seen.length, 2)
  assert.deepEqual(seen[0].summary, seen[1].summary)
  assert.deepEqual(seen[0].meta, seen[1].meta)
})

test("SD cannot supply client equity: server-saved equity is required and never returned", async () => {
  const withServer = await makeGeneratePOST({
    authorize: roleAuth("playbook.create", "SPORTING_DIRECTOR"),
    resolveSavedEquity: async () => 18_000_000_000,
  })(req(payload(999)))
  assert.equal(withServer.status, 200)
  assert.equal(JSON.stringify(await withServer.json()).includes("equity"), false)
  const missing = await makeGeneratePOST({
    authorize: roleAuth("playbook.create", "SPORTING_DIRECTOR"),
    resolveSavedEquity: async () => null,
  })(req(payload(999)))
  assert.equal(missing.status, 422)
  assert.equal((await missing.json()).code, "EQUITY_UNAVAILABLE")
})

test("invalid JSON/payload is rejected before any export", async () => {
  const bad = await makeGeneratePOST({ authorize: allow("OWNER") })(
    new Request("http://localhost/generate", { method: "POST", body: "not-json" }))
  assert.equal(bad.status, 400)
  const invalid = await makeExportPOST({ authorize: roleAuth("export.standard", "OWNER") })(req({ guardrails: { equity: -1 } }))
  assert.equal(invalid.status, 400)
  assert.deepEqual(exportHeaders(), {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="juara-playbook.pdf"',
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  })
})

function generatePlaybookSchemaSafe(input: unknown) { return playbookGenerateSchema.parse(input) }

test("PDF footer keeps full identity/role/time visible within bounded lines", () => {
  const meta = { downloader: "sd.qa@juara.test", role: "SPORTING_DIRECTOR", timestamp: "25/11/2026, 10.48.37" }
  const lines = identityFooterLines(meta)
  const joined = lines.join(" ")
  assert.ok(joined.includes("RAHASIA"))
  assert.ok(joined.includes(meta.downloader))
  assert.ok(joined.includes(meta.role))
  assert.ok(joined.includes(meta.timestamp))
  assert.ok(lines.every((l) => l.length <= 92))
  assert.ok(lines.length >= 1 && lines.length <= 3)
})
