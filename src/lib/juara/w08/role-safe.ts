import type { MonthlyProjectionDTO, RoleSafeProjectionDTO, W07Role } from "./policy.ts"

const FULL = new Set(["OWN", "CEO", "FIN"])
const RESTRICTED = new Set(["SPO", "COA", "SEC"])

export function projectForRole(projection: MonthlyProjectionDTO, role: string): RoleSafeProjectionDTO | { error: "UNSUPPORTED_ROLE" } {
  if (FULL.has(role)) {
    return { role: role as "OWN" | "CEO" | "FIN", projection }
  }
  if (RESTRICTED.has(role)) {
    return {
      role: role as "SPO" | "COA" | "SEC",
      policyVersion: projection.policyVersion,
      modelVersion: projection.modelVersion,
      clubId: projection.clubId,
      seasonId: projection.seasonId,
      periodCount: projection.periods.length,
      completenessStatus: projection.completeness.status,
      unavailableFieldNames: projection.completeness.unavailableFields.map((u) => u.field),
    }
  }
  return { error: "UNSUPPORTED_ROLE" }
}