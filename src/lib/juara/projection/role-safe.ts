/**
 * W08 role-safe aggregate DTO allowlist boundary. Restricted roles receive only
 * non-sensitive aggregate metadata: no amounts, SCR, event IDs, sources or exclusions.
 */

import { issue } from "./errors.ts"
import type {
  MonthlyProjectionDTO,
  ProjectionResult,
  RoleSafeProjectionDTO,
} from "./types.ts"

const FULL_ROLES = new Set(["OWN", "CEO", "FIN"])
const RESTRICTED_ROLES = new Set(["SPO", "COA", "SEC"])

export function projectForRole(projection: MonthlyProjectionDTO, role: unknown): ProjectionResult {
  if (typeof role !== "string") {
    return {
      ok: false,
      issues: [issue("UNSUPPORTED_ROLE", "role", "Role tidak didukung.")],
    }
  }
  if (FULL_ROLES.has(role)) {
    return {
      ok: true,
      output: {
        role: role as "OWN" | "CEO" | "FIN",
        projection,
      } satisfies RoleSafeProjectionDTO,
    }
  }
  if (RESTRICTED_ROLES.has(role)) {
    return {
      ok: true,
      output: {
        role: role as "SPO" | "COA" | "SEC",
        policyVersion: projection.policyVersion,
        modelVersion: projection.modelVersion,
        clubId: projection.clubId,
        seasonId: projection.seasonId,
        periodCount: projection.periods.length,
        completenessStatus: projection.completeness.status,
        unavailableFieldNames: projection.completeness.unavailableFields.map((entry) => entry.field),
      } satisfies RoleSafeProjectionDTO,
    }
  }
  return {
    ok: false,
    issues: [issue("UNSUPPORTED_ROLE", "role", `Role tidak didukung: ${role}.`)],
  }
}
