// W08 — SATU test negatif untuk semantik "as-of month-end".
// Kasus: S1-X01 (2026-13), S1-X02 (format salah / missing).
// Sumber: docs/execution/W08-TEST-MATRIX-2026-11-29.md
import test from "node:test";
import assert from "node:assert/strict";
import { validateAsOfMonthEnd } from "../../../src/lib/juara/projection/validate.ts";

test("NEG as-of month-end: bulan invalid dan format salah ditolak dengan error eksplisit", () => {
  const negative = ["2026-13", "2026/02", "2026-00", "", undefined];
  for (const bad of negative) {
    const r = validateAsOfMonthEnd(bad);
    assert.equal(r.ok, false, `input ${String(bad)} seharusnya ditolak`);
    if (!r.ok) {
      assert.ok(
        r.error.code === "INVALID_AS_OF_MONTH_END" || r.error.code === "INVALID_SCHEMA",
        `error code tak terduga untuk ${String(bad)}: ${r.error.code}`,
      );
    }
  }
  const specific = validateAsOfMonthEnd("2026-13");
  assert.equal(specific.ok, false);
  if (!specific.ok) assert.equal(specific.error.code, "INVALID_AS_OF_MONTH_END");

  // guard: nilai valid tidak ikut tertolak
  assert.equal(validateAsOfMonthEnd("2026-02").ok, true);
});
