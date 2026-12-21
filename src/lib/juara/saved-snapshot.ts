import { can } from "./capabilities.ts"
import { generatePlaybookSummary } from "./playbook.ts"
import { projectTacticalProfile } from "./saved-schema.ts"
import type { JuaraRole } from "./rbac.ts"
import type { PlaybookGenerateInput } from "./validation.ts"

/**
 * Decrypted persisted row only. Every field here comes from the saved playbook row or its
 * row-bound encrypted blob. Live club configuration is NOT part of this type.
 */
export interface SavedSnapshot {
  id: string
  clubId: string
  versionName: string
  horizonYears: 1 | 3
  targetOutcome: PlaybookGenerateInput["targetOutcome"]
  tacticalDna: PlaybookGenerateInput["tacticalDna"]
  baseFormation: string
  philosophy: { star: number; competitive: number; academy: number }
  scrMax: number
  equity: number | null
  tacticalProfile: Record<string, unknown>
  createdAt: string
}

/** Live juara_clubs context, deliberately segregated from SAVED_SNAPSHOT claims. */
export interface CurrentClubContext {
  label: "CURRENT_CLUB_CONTEXT"
  note: string
  leagueTier: PlaybookGenerateInput["leagueTier"]
}

export function currentClubContext(leagueTier: PlaybookGenerateInput["leagueTier"]): CurrentClubContext {
  return {
    label: "CURRENT_CLUB_CONTEXT",
    note: "Konfigurasi klub saat ini — bukan field snapshot tersimpan dan bukan data historis.",
    leagueTier,
  }
}

/** Role allowlist for the detail response: SD never receives equity or any ciphertext. */
export function detailForRole(snapshot: SavedSnapshot, role: JuaraRole) {
  const profile = projectTacticalProfile(snapshot.tacticalProfile)
  const detail: Record<string, unknown> = {
    id: snapshot.id,
    versionName: snapshot.versionName,
    horizonYears: snapshot.horizonYears,
    targetOutcome: snapshot.targetOutcome,
    tacticalDna: snapshot.tacticalDna,
    baseFormation: snapshot.baseFormation,
    philosophy: snapshot.philosophy,
    scrMax: snapshot.scrMax,
    createdAt: snapshot.createdAt,
    source: "SAVED_SNAPSHOT",
  }
  // Explicit nested allowlist: never pass a decoded blob through verbatim.
  if (profile) detail.tacticalProfile = profile
  if (can("salary.read", role)) detail.equity = snapshot.equity
  return detail
}

/** Map persisted scalars back to generator input. No current draft or current finance is read. */
export function inputFromSaved(
  snapshot: SavedSnapshot,
  currentLeagueTier: PlaybookGenerateInput["leagueTier"]
): PlaybookGenerateInput {
  const p = projectTacticalProfile(snapshot.tacticalProfile) ?? {}
  const optional = (key: string): string | undefined => typeof p[key] === "string" ? p[key] as string : undefined
  return {
    // Explicitly CURRENT club context, used only to satisfy schema shape.
    // generatePlaybookSummary does not consume leagueTier; changing it cannot alter saved output.
    leagueTier: currentLeagueTier,
    horizonYears: snapshot.horizonYears,
    targetOutcome: snapshot.targetOutcome,
    tacticalDna: snapshot.tacticalDna,
    formationMode: snapshot.baseFormation ? "MANUAL" : "AUTO",
    baseFormation: snapshot.baseFormation,
    mentality: optional("mentality") as PlaybookGenerateInput["mentality"],
    tempo: optional("tempo") as PlaybookGenerateInput["tempo"],
    pressing: optional("pressing") as PlaybookGenerateInput["pressing"],
    defensiveLine: optional("defensiveLine") as PlaybookGenerateInput["defensiveLine"],
    width: optional("width") as PlaybookGenerateInput["width"],
    passingStyle: optional("passingStyle") as PlaybookGenerateInput["passingStyle"],
    philosophy: snapshot.philosophy,
    guardrails: { equity: snapshot.equity ?? 1, scrMax: snapshot.scrMax },
  }
}

/** Summary derived ONLY from persisted fields; never from a current wizard draft or live finance. */
export function summaryFromSaved(snapshot: SavedSnapshot, currentLeagueTier: PlaybookGenerateInput["leagueTier"]) {
  const summary = generatePlaybookSummary(inputFromSaved(snapshot, currentLeagueTier))
  // The persisted encrypted tactical profile is authoritative for a saved snapshot.
  const profile = projectTacticalProfile(snapshot.tacticalProfile)
  if (profile) return { ...summary, tacticalProfile: profile }
  return summary
}
