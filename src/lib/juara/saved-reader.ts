import { parseDecodedSavedRow, projectTacticalProfile, tacticalProfileSchema } from "./saved-schema.ts"
import { currentClubContext, type CurrentClubContext, type SavedSnapshot } from "./saved-snapshot.ts"
import type { PlaybookGenerateInput } from "./validation.ts"

export interface SavedRecord {
  snapshot: SavedSnapshot
  currentClub: CurrentClubContext
}

export type SavedReader = (clubId: string, id: string) => Promise<SavedRecord | null>

export interface DecodedSavedInput {
  row: {
    id: unknown
    club_id: unknown
    version_name: unknown
    horizon_years: unknown
    target_sporting_outcome: unknown
    tactical_dna_type: unknown
    base_formation: unknown
    philosophy_star_pct: unknown
    philosophy_prime_pct: unknown
    philosophy_academy_pct: unknown
    scr_max_threshold_pct: unknown
    owner_equity_injection_enc: unknown
    tactical_profile_enc: unknown
    created_at: unknown
  }
  club: { league_tier: unknown }
  equityText: string
  profileText: string
}

/**
 * REAL production mapping function, shared by the SQL reader and the negative tests.
 * Strict row/profile validation; live club league is returned only as CURRENT_CLUB_CONTEXT.
 */
export function mapDecodedSavedRow(input: DecodedSavedInput & { expectedClubId: string }): SavedRecord | null {
  const { row, club, equityText, profileText } = input
  if (String(row.club_id) !== input.expectedClubId) return null
  const horizon = Number(row.horizon_years)
  if (horizon !== 1 && horizon !== 3) return null
  if (typeof club.league_tier !== "string" || !club.league_tier) return null
  const ALLOWED_ROW_KEYS = [
    "id", "club_id", "version_name", "horizon_years", "target_sporting_outcome",
    "tactical_dna_type", "base_formation", "philosophy_star_pct", "philosophy_prime_pct",
    "philosophy_academy_pct", "scr_max_threshold_pct", "owner_equity_injection_enc",
    "tactical_profile_enc", "created_at",
  ]
  if (Object.keys(row).some((k) => !ALLOWED_ROW_KEYS.includes(k))) return null
  let profile: Record<string, unknown> | null = null
  try {
    const strict = tacticalProfileSchema.safeParse(JSON.parse(profileText))
    if (!strict.success) return null
    profile = projectTacticalProfile(strict.data)
  } catch { return null }
  if (!profile) return null
  const valid = parseDecodedSavedRow({
    id: String(row.id), club_id: String(row.club_id), version_name: String(row.version_name),
    horizon_years: horizon,
    target_sporting_outcome: row.target_sporting_outcome,
    tactical_dna_type: row.tactical_dna_type,
    base_formation: String(row.base_formation || ""),
    philosophy_star_pct: Number(row.philosophy_star_pct),
    philosophy_prime_pct: Number(row.philosophy_prime_pct),
    philosophy_academy_pct: Number(row.philosophy_academy_pct),
    scr_max_threshold_pct: Number(row.scr_max_threshold_pct),
    equity: Number(equityText),
    tacticalProfile: profile,
    created_at: String(row.created_at),
  })
  if (!valid) return null
  const snapshot: SavedSnapshot = {
    id: valid.id, clubId: valid.club_id, versionName: valid.version_name,
    horizonYears: valid.horizon_years, targetOutcome: valid.target_sporting_outcome,
    tacticalDna: valid.tactical_dna_type, baseFormation: valid.base_formation,
    philosophy: { star: valid.philosophy_star_pct, competitive: valid.philosophy_prime_pct, academy: valid.philosophy_academy_pct },
    scrMax: valid.scr_max_threshold_pct, equity: valid.equity,
    tacticalProfile: profile, createdAt: valid.created_at,
  }
  return { snapshot, currentClub: currentClubContext(club.league_tier as PlaybookGenerateInput["leagueTier"]) }
}

/**
 * Production reader: club-scoped SQL + row-id AAD decryption, then REAL mapping above.
 * Missing/foreign row, bad key, malformed profile, array/extra-key or bad scalar/enum => null.
 */
export async function productionSavedReader(clubId: string, id: string): Promise<SavedRecord | null> {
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
  const { data: club } = await supabase.from("juara_clubs").select("league_tier").eq("id", clubId).maybeSingle()
  if (!club) return null
  try {
    const equityText = decryptField(Buffer.from(String(row.owner_equity_injection_enc).slice(2), "hex"),
      keyring.key, clubId, "juara_playbooks", "owner_equity_injection_enc", id)
    const profileText = decryptField(Buffer.from(String(row.tactical_profile_enc).slice(2), "hex"),
      keyring.key, clubId, "juara_playbooks", "tactical_profile_enc", id)
    return mapDecodedSavedRow({ row, club: { league_tier: club.league_tier }, equityText, profileText, expectedClubId: clubId })
  } catch { return null }
}
