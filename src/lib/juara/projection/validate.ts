// W08 v1 — validator minimal untuk semantik as-of month-end.
// Sumber: docs/execution/W08-V1-SEMANTICS-DECISION.md (semantik 1).
// Pure, deterministik, tanpa DB/provider/produksi.

export type AsOfErrorCode = "INVALID_SCHEMA" | "INVALID_AS_OF_MONTH_END";

export type AsOfResult =
  | { ok: true; asOfMonth: string }
  | { ok: false; error: { code: AsOfErrorCode; message: string } };

const AS_OF_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validateAsOfMonthEnd(input: unknown): AsOfResult {
  if (typeof input !== "string") {
    return {
      ok: false,
      error: { code: "INVALID_SCHEMA", message: "as_of_month harus string YYYY-MM" },
    };
  }
  if (!AS_OF_MONTH.test(input)) {
    return {
      ok: false,
      error: {
        code: "INVALID_AS_OF_MONTH_END",
        message: `as_of_month tidak valid: ${input}`,
      },
    };
  }
  return { ok: true, asOfMonth: input };
}
