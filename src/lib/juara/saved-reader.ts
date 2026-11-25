import type { SavedSnapshot } from "./saved-snapshot.ts"

export type SavedReader = (clubId: string, id: string) => Promise<SavedSnapshot | null>

/**
 * Production reader: club-scoped SQL + row-bound decryption with row-id AAD.
 * Foreign ID, missing row, bad key or malformed blob => null (fail closed).
 */
export async function productionSavedReader(clubId: string, id: string): Promise<SavedSnapshot | null> {
  const { createClient } = await import("../supabase/server.ts")
  const { getActiveKey } = await import("./keyring.ts")
  const { decryptField } = await import("./field-crypto.ts")
  const keyring = getActiveKey()
  if (!keyring) return null
  const supabase = await createClient()
  const { data: row } = await supabase.from("juara_playbooks")
    .select("id,club_id,version_name,horizon_years,target_sporting_outcome,tactical_dna_type,base_formation,philosophy_star_pct,philosophy_prime_pct,philosophy_academy_pct,owner_equity_injection_enc,tactical_profile_enc,scr_max_threshold_pct,created_at")
    .eq("id", id).eq("club_id", clubId).maybeSingle()
  if (!row) return null
  const horizon = Number(row.horizon_years)
  if (horizon !== 1 && horizon !== 3) return null
  const { data: club } = await supabase.from("juara_clubs").select("league_tier").eq("id", clubId).maybeSingle()
  if (!club?.league_tier) return null
  try {
    const equityText = decryptField(Buffer.from(String(row.owner_equity_injection_enc).slice(2), "hex"),
      keyring.key, clubId, "juara_playbooks", "owner_equity_injection_enc", id)
    const profileText = decryptField(Buffer.from(String(row.tactical_profile_enc).slice(2), "hex"),
      keyring.key, clubId, "juara_playbooks", "tactical_profile_enc", id)
    const equity = Number(equityText)
    const profile = JSON.parse(profileText)
    if (!Number.isFinite(equity) || equity <= 0 || !profile || typeof profile !== "object") return null
    return {
      id: String(row.id), clubId: String(row.club_id), versionName: String(row.version_name),
      horizonYears: horizon,
      targetOutcome: row.target_sporting_outcome as SavedSnapshot["targetOutcome"],
      tacticalDna: row.tactical_dna_type as SavedSnapshot["tacticalDna"],
      baseFormation: String(row.base_formation || ""),
      leagueTier: club.league_tier as SavedSnapshot["leagueTier"],
      philosophy: { star: Number(row.philosophy_star_pct), competitive: Number(row.philosophy_prime_pct), academy: Number(row.philosophy_academy_pct) },
      scrMax: Number(row.scr_max_threshold_pct), equity,
      tacticalProfile: profile as Record<string, unknown>, createdAt: String(row.created_at),
    }
  } catch { return null }
}
