import { can } from "./capabilities.ts"
import { generatePlaybookSummary } from "./playbook.ts"
import type { JuaraRole } from "./rbac.ts"
import type { PlaybookGenerateInput } from "./validation.ts"

/** Decrypted persisted row. Never includes raw ciphertext. */
export interface SavedSnapshot {
  id: string
  clubId: string
  versionName: string
  horizonYears: 1 | 3
  targetOutcome: PlaybookGenerateInput["targetOutcome"]
  tacticalDna: PlaybookGenerateInput["tacticalDna"]
  baseFormation: string
  leagueTier: PlaybookGenerateInput["leagueTier"]
  philosophy: { star: number; competitive: number; academy: number }
  scrMax: number
  equity: number | null
  tacticalProfile: Record<string, unknown>
  createdAt: string
}

/** Role allowlist for the detail response: SD never receives equity or any ciphertext. */
export function detailForRole(snapshot: SavedSnapshot, role: JuaraRole) {
  const detail: Record<string, unknown> = {
    id: snapshot.id,
    versionName: snapshot.versionName,
    horizonYears: snapshot.horizonYears,
    targetOutcome: snapshot.targetOutcome,
    tacticalDna: snapshot.tacticalDna,
    baseFormation: snapshot.baseFormation,
    leagueTier: snapshot.leagueTier,
    philosophy: snapshot.philosophy,
    scrMax: snapshot.scrMax,
    tacticalProfile: snapshot.tacticalProfile,
    createdAt: snapshot.createdAt,
    source: "SAVED_SNAPSHOT",
  }
  if (can("salary.read", role)) detail.equity = snapshot.equity
  return detail
}

/** Map persisted scalars back to generator input. No current draft or current finance is read. */
export function inputFromSaved(snapshot: SavedSnapshot): PlaybookGenerateInput {
  const p = snapshot.tacticalProfile
  const optional = (key: string): string | undefined => typeof p[key] === "string" ? p[key] as string : undefined
  return {
    leagueTier: snapshot.leagueTier,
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
export function summaryFromSaved(snapshot: SavedSnapshot) {
  const summary = generatePlaybookSummary(inputFromSaved(snapshot))
  // The persisted encrypted tactical profile is authoritative for a saved snapshot.
  if (snapshot.tacticalProfile && typeof snapshot.tacticalProfile === "object") {
    return { ...summary, tacticalProfile: snapshot.tacticalProfile }
  }
  return summary
}
