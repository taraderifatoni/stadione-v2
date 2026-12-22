import test from "node:test"
import assert from "node:assert/strict"
import {
  makeProjectionPreviewPOST,
  type AuthorizeProjection,
} from "../../src/app/api/juara/v1/projection/preview/route.ts"
import {
  TREAT_EXPENSE,
  TREAT_NONE,
  makeEvent,
  makeInput,
  money,
} from "./projection/fixtures/projection-fixtures.ts"

const CLUB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const FOREIGN_CLUB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

function authOk(role = "OWNER", clubId = CLUB): () => Promise<AuthorizeProjection> {
  return async () => ({ ok: true, userId: "user-1", clubId, role })
}

function authDenied(
  status: 401 | 403,
  code: string,
  error = "Akses ditolak"
): () => Promise<AuthorizeProjection> {
  return async () => ({ ok: false, status, code, error })
}

function postJson(
  body: unknown,
  authorize: () => Promise<AuthorizeProjection>,
  projectCore?: Parameters<typeof makeProjectionPreviewPOST>[0]["projectCore"]
) {
  return makeProjectionPreviewPOST({
    authorize,
    ...(projectCore ? { projectCore } : {}),
  })(
    new Request("http://localhost/api/juara/v1/projection/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  )
}

function buildValidPayload(overrides: Record<string, unknown> = {}) {
  const events = [
    makeEvent({
      eventId: "E_REV_SECRET",
      sourceLabel: "Sponsor Rahasia",
      sourceRef: "SP-SECRET-99",
      clubId: CLUB,
      effectiveDate: "2026-07-05",
      cashClass: "OPERATING",
      flowKind: "CASH_IN",
      amount: money("20000000"),
      revenue: true,
      scrDenominator: true,
    }),
    makeEvent({
      eventId: "E_COST_SECRET",
      sourceLabel: "Gaji Skuad Rahasia",
      sourceRef: "PAY-SECRET-01",
      clubId: CLUB,
      effectiveDate: "2026-07-18",
      cashClass: "OPERATING",
      flowKind: "CASH_OUT",
      amount: money("8000000"),
      scrNumerator: true,
    }),
    makeEvent({
      eventId: "E_EXCLUDED_SECRET",
      sourceLabel: "Biaya Pasca Horizon",
      sourceRef: "FUT-SECRET-02",
      clubId: CLUB,
      effectiveDate: "2026-09-10",
      cashClass: "OPERATING",
      flowKind: "CASH_OUT",
      amount: money("3000000"),
      scrNumerator: true,
    }),
  ]
  return makeInput({
    clubId: CLUB,
    startPeriod: "2026-07",
    asOfDate: "2026-08-31",
    openingCash: money("50000000"),
    events,
    costTreatments: {
      E_REV_SECRET: TREAT_NONE,
      E_COST_SECRET: TREAT_EXPENSE,
      E_EXCLUDED_SECRET: TREAT_EXPENSE,
    },
    overrides,
  })
}

test("projection preview route: 401 unauthenticated never executes core", async () => {
  let called = 0
  const res = await postJson(
    buildValidPayload(),
    authDenied(401, "UNAUTHENTICATED", "Butuh sesi login"),
    (input) => {
      called += 1
      return { ok: false, issues: [{ code: "UNEXPECTED", path: "$", message: String(input) }] }
    }
  )
  assert.equal(res.status, 401)
  const body = (await res.json()) as Record<string, unknown>
  assert.equal(body.ok, false)
  assert.equal(body.code, "UNAUTHENTICATED")
  assert.equal(called, 0)
})

test("projection preview route: 403 forbidden / no-club / unsupported role never executes core", async () => {
  for (const authorize of [
    authDenied(403, "FORBIDDEN"),
    authDenied(403, "NO_CLUB"),
    authOk("UNKNOWN_ROLE"),
  ]) {
    let called = 0
    const res = await postJson(buildValidPayload(), authorize, () => {
      called += 1
      return { ok: false, issues: [] }
    })
    assert.equal(res.status, 403)
    const body = (await res.json()) as Record<string, unknown>
    assert.equal(body.ok, false)
    assert.ok(typeof body.code === "string" && body.code.length > 0)
    assert.equal(called, 0)
  }
})

test("projection preview route: rejects foreign club_id or clubId with 403 CROSS_TENANT", async () => {
  const withSnake = await postJson(
    { ...buildValidPayload(), club_id: FOREIGN_CLUB },
    authOk("OWNER")
  )
  assert.equal(withSnake.status, 403)
  assert.equal(((await withSnake.json()) as Record<string, unknown>).code, "CROSS_TENANT")

  const withCamel = await postJson(
    { ...buildValidPayload(), clubId: FOREIGN_CLUB },
    authOk("OWNER")
  )
  assert.equal(withCamel.status, 403)
  assert.equal(((await withCamel.json()) as Record<string, unknown>).code, "CROSS_TENANT")

  const withMatchingSnake = await postJson(
    { ...buildValidPayload(), club_id: CLUB },
    authOk("OWNER")
  )
  assert.equal(withMatchingSnake.status, 200)
})

test("projection preview route: malformed JSON, non-object envelopes, empty body and oversized payloads return 400", async () => {
  const badJson = await postJson("{not-json", authOk("OWNER"))
  assert.equal(badJson.status, 400)
  assert.equal(((await badJson.json()) as Record<string, unknown>).code, "INVALID_JSON")

  const empty = await postJson("   ", authOk("OWNER"))
  assert.equal(empty.status, 400)
  assert.equal(((await empty.json()) as Record<string, unknown>).code, "INVALID_ENVELOPE")

  for (const envelope of [null, [], 42]) {
    const res = await postJson(envelope, authOk("OWNER"))
    assert.equal(res.status, 400)
    assert.equal(((await res.json()) as Record<string, unknown>).code, "INVALID_ENVELOPE")
  }
  const stringEnvelope = await postJson(JSON.stringify("string-payload"), authOk("OWNER"))
  assert.equal(stringEnvelope.status, 400)
  assert.equal(((await stringEnvelope.json()) as Record<string, unknown>).code, "INVALID_ENVELOPE")

  const declaredHuge = await makeProjectionPreviewPOST({ authorize: authOk("OWNER") })(
    new Request("http://localhost/api/juara/v1/projection/preview", {
      method: "POST",
      headers: { "Content-Length": "2097152" },
      body: "{}",
    })
  )
  assert.equal(declaredHuge.status, 400)
  assert.equal(((await declaredHuge.json()) as Record<string, unknown>).code, "REQUEST_TOO_LARGE")

  let reads = 0
  let cancelled = false
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      reads += 1
      if (reads > 10) {
        controller.close()
        return
      }
      controller.enqueue(new Uint8Array(262144).fill(97))
    },
    cancel() {
      cancelled = true
    },
  })
  const streamReq = new Request("http://localhost/api/juara/v1/projection/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: stream,
    duplex: "half",
  } as RequestInit & { duplex: "half" })
  const streamedHuge = await makeProjectionPreviewPOST({ authorize: authOk("OWNER") })(streamReq)
  assert.equal(streamedHuge.status, 400)
  assert.equal(((await streamedHuge.json()) as Record<string, unknown>).code, "REQUEST_TOO_LARGE")
  assert.equal(cancelled, true)
  assert.ok(reads < 10)
})

test("projection preview route: rejects supersedes with explicit 400 SUPERSEDES_UNSUPPORTED", async () => {
  const payload = buildValidPayload()
  payload.events[0] = { ...payload.events[0], supersedes: "E_PREV_01" }
  const res = await postJson(payload, authOk("OWNER"))
  assert.equal(res.status, 400)
  const body = (await res.json()) as {
    ok: boolean
    code: string
    error: string
    issues: Array<{ code: string; path: string; message: string }>
  }
  assert.equal(body.ok, false)
  assert.equal(body.code, "SUPERSEDES_UNSUPPORTED")
  assert.ok(body.issues.some((i) => i.code === "SUPERSEDES_UNSUPPORTED"))
})

test("projection preview route: maps projection validation errors to 400 with explicit codes", async () => {
  const badAsOf = await postJson(
    buildValidPayload({ asOfDate: "2026-07-15" }),
    authOk("OWNER")
  )
  assert.equal(badAsOf.status, 400)
  assert.equal(((await badAsOf.json()) as Record<string, unknown>).code, "INVALID_AS_OF_MONTH_END")

  const badHorizon = await postJson(
    buildValidPayload({ startPeriod: "2026-10", asOfDate: "2026-08-31" }),
    authOk("OWNER")
  )
  assert.equal(badHorizon.status, 400)
  assert.equal(((await badHorizon.json()) as Record<string, unknown>).code, "INVALID_HORIZON")

  const badPolicy = await postJson(
    buildValidPayload({ policyVersion: "w08-monthly-projection-v99" }),
    authOk("OWNER")
  )
  assert.equal(badPolicy.status, 400)
  assert.equal(((await badPolicy.json()) as Record<string, unknown>).code, "UNSUPPORTED_POLICY_VERSION")

  const missingTreatment = buildValidPayload()
  delete missingTreatment.modelPolicy.costTreatments.E_COST_SECRET
  const badTreatment = await postJson(missingTreatment, authOk("OWNER"))
  assert.equal(badTreatment.status, 400)
  assert.equal(((await badTreatment.json()) as Record<string, unknown>).code, "UNKNOWN_TREATMENT")
})

test("projection preview route: OWNER/CEO/FIN receive full projection DTO including totals and SCR", async () => {
  for (const [role, expectedW07Role] of [
    ["OWNER", "OWN"],
    ["CEO", "CEO"],
    ["FINANCE_CONTROLLER", "FIN"],
  ] as const) {
    const res = await postJson(buildValidPayload(), authOk(role))
    assert.equal(res.status, 200)
    const body = (await res.json()) as {
      ok: boolean
      previewOnly: boolean
      role: string
      projection: {
        clubId: string
        periods: Array<{ period: string; closingCash: { amountMinor: string } }>
        totals: { totalInflow: { amountMinor: string }; totalOutflow: { amountMinor: string } }
        scr: { status: string; roundedRatioBps?: string; zone?: string }
        completeness: { status: string; excludedEvents: Array<{ eventId: string; reason: string }> }
      }
    }
    assert.equal(body.ok, true)
    assert.equal(body.previewOnly, true)
    assert.equal(body.role, expectedW07Role)
    assert.equal(body.projection.clubId, CLUB)
    assert.equal(body.projection.periods.length, 2)
    assert.equal(body.projection.periods[0].period, "2026-07")
    assert.equal(body.projection.periods[1].period, "2026-08")
    assert.equal(body.projection.totals.totalInflow.amountMinor, "20000000")
    assert.equal(body.projection.totals.totalOutflow.amountMinor, "8000000")
    assert.equal(body.projection.periods[1].closingCash.amountMinor, "62000000")
    assert.equal(body.projection.scr.status, "AVAILABLE")
    assert.equal(body.projection.scr.roundedRatioBps, "4000")
    assert.equal(body.projection.scr.zone, "GREEN")
    assert.equal(body.projection.completeness.status, "PARTIAL")
    assert.equal(body.projection.completeness.excludedEvents[0]?.eventId, "E_EXCLUDED_SECRET")
  }
})

test("projection preview route: OWNER receives SCR UNAVAILABLE state with explicit reason when denominator missing", async () => {
  const payload = makeInput({
    clubId: CLUB,
    startPeriod: "2026-07",
    asOfDate: "2026-07-31",
    openingCash: money("10000000"),
    events: [
      makeEvent({
        eventId: "E_ONLY_COST",
        clubId: CLUB,
        effectiveDate: "2026-07-10",
        cashClass: "OPERATING",
        flowKind: "CASH_OUT",
        amount: money("2500000"),
        scrNumerator: true,
      }),
    ],
    costTreatments: { E_ONLY_COST: TREAT_EXPENSE },
  })
  const res = await postJson(payload, authOk("OWNER"))
  assert.equal(res.status, 200)
  const body = (await res.json()) as {
    ok: boolean
    projection: {
      scr: { status: string; reason: string; unavailableFields: string[] }
      completeness: { unavailableFields: Array<{ field: string; reason: string }> }
    }
  }
  assert.equal(body.ok, true)
  assert.equal(body.projection.scr.status, "UNAVAILABLE")
  assert.equal(body.projection.scr.reason, "DENOMINATOR_MISSING")
  assert.deepEqual(body.projection.scr.unavailableFields, ["scrDenominator"])
  assert.deepEqual(body.projection.completeness.unavailableFields, [
    { field: "scrDenominator", reason: "DENOMINATOR_MISSING" },
  ])
})

test("projection preview route: restricted roles (SPO, COA, SEC) never receive amounts, SCR, eventId, or exclusion details", async () => {
  const payload = buildValidPayload()
  for (const [role, expectedW07Role] of [
    ["SPORTING_DIRECTOR", "SPO"],
    ["HEAD_COACH", "COA"],
    ["CLUB_SECRETARY", "SEC"],
    ["SPO", "SPO"],
    ["COA", "COA"],
    ["SEC", "SEC"],
  ] as const) {
    const res = await postJson(payload, authOk(role))
    assert.equal(res.status, 200)
    const body = (await res.json()) as Record<string, unknown>

    assert.deepEqual(Object.keys(body).sort(), [
      "clubId",
      "completenessStatus",
      "modelVersion",
      "ok",
      "periodCount",
      "policyVersion",
      "previewOnly",
      "role",
      "seasonId",
      "unavailableFieldNames",
    ])
    assert.equal(body.ok, true)
    assert.equal(body.previewOnly, true)
    assert.equal(body.role, expectedW07Role)
    assert.equal(body.clubId, CLUB)
    assert.equal(body.periodCount, 2)
    assert.equal(body.completenessStatus, "PARTIAL")
    assert.deepEqual(body.unavailableFieldNames, [])

    assert.equal("projection" in body, false)
    const serialized = JSON.stringify(body)
    const forbiddenTokens = [
      '"projection"',
      "amountMinor",
      "50000000",
      "20000000",
      "8000000",
      "62000000",
      "3000000",
      "openingCash",
      "closingCash",
      "operatingInflow",
      "recognizedRevenue",
      "recognizedExpense",
      "scrNumerator",
      "scrDenominator",
      "roundedRatioBps",
      "4000",
      "GREEN",
      "E_REV_SECRET",
      "E_COST_SECRET",
      "E_EXCLUDED_SECRET",
      "includedEventIds",
      "excludedEvents",
      "AFTER_AS_OF",
      "BEFORE_HORIZON",
      "Sponsor Rahasia",
      "SP-SECRET-99",
      "Gaji Skuad Rahasia",
      "contributions",
      "totals",
      "periods",
    ]
    for (const token of forbiddenTokens) {
      assert.equal(
        serialized.includes(token),
        false,
        `Restricted role ${role} leaked forbidden token: ${token}`
      )
    }
  }
})
