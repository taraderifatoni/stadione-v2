// P0-04 — test negatif redaksi response API.
// Role tanpa hak tidak boleh menerima field gaji/equity/P&L, termasuk di objek bersarang/array.
import test from "node:test"
import assert from "node:assert/strict"
import { redactResponse, redactedJson } from "../../src/lib/juara/server/redacted-json.ts"
import type { JuaraRole } from "../../src/lib/juara/rbac.ts"

const sensitiveBody = {
  ok: true,
  playbooks: [
    {
      id: "pb-1",
      targetOutcome: "PROMOTION",
      baseSalaryMonthly: 15_000_000,
      contractValue: 99_000_000,
      pnl: 2_000_000,
      guardrails: { scrMax: 65, equity: 40_000_000, profit: 7_000_000 },
    },
  ],
  metadata: { gajiPokok: 10_000_000, labaRugi: 5_000_000, note: "aman" },
}

function containsSensitive(value: unknown): boolean {
  const json = JSON.stringify(value)
  return /baseSalaryMonthly|contractValue|equity|"pnl"|gajiPokok|labaRugi|profit/i.test(json)
}

const denied: JuaraRole[] = ["SPORTING_DIRECTOR", "HEAD_COACH", "CLUB_SECRETARY"]

test("NEG P0-04: field sensitif bocor untuk role tanpa hak — DITOLAK", () => {
  for (const role of denied) {
    const out = redactResponse(sensitiveBody, role)
    assert.equal(containsSensitive(out), false, `role ${role} masih menerima field sensitif`)
    assert.equal((out as { ok?: unknown }).ok, true)
  }
})

test("POS P0-04: OWNER/CEO/FINANCE tetap menerima field yang diizinkan", () => {
  for (const role of ["OWNER", "CEO", "FINANCE_CONTROLLER"] as JuaraRole[]) {
    const out = redactResponse(sensitiveBody, role) as typeof sensitiveBody
    assert.equal(out.playbooks[0].baseSalaryMonthly, 15_000_000)
    assert.equal(out.playbooks[0].contractValue, 99_000_000)
    assert.equal(out.playbooks[0].pnl, 2_000_000)
    assert.equal(out.playbooks[0].guardrails.equity, 40_000_000)
  }
})

test("POS P0-04: redactedJson menghasilkan Response dengan body bersih", async () => {
  const res = redactedJson(sensitiveBody, "HEAD_COACH")
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(containsSensitive(body), false)
  assert.equal((body as { ok?: unknown }).ok, true)
})

test("POS P0-04: field bukan sensitif tidak ikut terbuang", () => {
  const out = redactResponse({ id: "pb-1", targetOutcome: "PROMOTION", status: "DRAFT" }, "CLUB_SECRETARY")
  assert.deepEqual(out, { id: "pb-1", targetOutcome: "PROMOTION", status: "DRAFT" })
})
