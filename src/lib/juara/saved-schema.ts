import { z } from "zod"

/** Explicit allowlist for decoded saved-playbook data. Extra keys and arrays are rejected. */

const phaseModelSchema = z.object({
  inPossession: z.string().max(800),
  attackingTransition: z.string().max(800),
  outOfPossession: z.string().max(800),
  defensiveTransition: z.string().max(800),
  recruitment: z.string().max(800),
  source: z.enum(["PRD 8.1 (data terukur)", "Rasionalisasi PM (kualitatif)"]),
}).strict()

export const tacticalProfileSchema = z.object({
  formation: z.string().min(2).max(20),
  formationSource: z.enum(["AUTO", "MANUAL"]),
  formationInPossession: z.string().min(2).max(20),
  formationOutOfPossession: z.string().min(2).max(20),
  fmPreset: z.string().max(200),
  dnaLabel: z.string().max(200),
  dnaDescription: z.string().max(1200),
  mentality: z.enum(["DEFENSIVE", "BALANCED", "POSITIVE", "ATTACKING"]),
  tempo: z.enum(["LOW", "STANDARD", "HIGH"]),
  pressing: z.enum(["LOW", "MEDIUM", "HIGH", "VERY_HIGH"]),
  defensiveLine: z.enum(["DEEP", "STANDARD", "HIGH"]),
  width: z.enum(["NARROW", "STANDARD", "WIDE"]),
  passingStyle: z.enum(["DIRECT", "MIXED", "POSSESSION"]),
  phaseModel: phaseModelSchema,
}).strict()

/** Same shape without .strict(): unknown/nested keys are stripped by zod, not passed through. */
export const tacticalProfileAllowlistSchema = z.object(tacticalProfileSchema.shape)

export const TACTICAL_PROFILE_KEYS = Object.keys(tacticalProfileSchema.shape) as Array<keyof z.infer<typeof tacticalProfileSchema>>

/** Project ONLY the allowlisted tactical fields. Malformed/array input => null; extra keys are dropped. */
export function projectTacticalProfile(value: unknown): Record<string, unknown> | null {
  const parsed = tacticalProfileAllowlistSchema.safeParse(value)
  if (!parsed.success) return null
  const out: Record<string, unknown> = {}
  for (const key of TACTICAL_PROFILE_KEYS) out[key] = parsed.data[key]
  return out
}

export const decodedSavedRowSchema = z.object({
  id: z.string().uuid(),
  club_id: z.string().uuid(),
  version_name: z.string().min(1).max(150),
  horizon_years: z.union([z.literal(1), z.literal(3)]),
  target_sporting_outcome: z.enum(["CHAMPION", "PROMOTION", "TOP_4", "MID_TABLE_SUSTAINABLE"]),
  tactical_dna_type: z.enum([
    "HIGH_PRESSING", "POSITIONAL_PLAY", "VERTICAL_COUNTER", "BALANCED_HYBRID",
    "TOTAL_FOOTBALL", "CATENACCIO", "WING_PLAY", "DIAMOND_MIDFIELD",
    "FALSE_NINE", "DIRECT_PHYSICAL",
  ]),
  base_formation: z.string().max(20),
  philosophy_star_pct: z.number().int().min(0).max(100),
  philosophy_prime_pct: z.number().int().min(0).max(100),
  philosophy_academy_pct: z.number().int().min(0).max(100),
  scr_max_threshold_pct: z.number().min(58).max(100),
  equity: z.number().positive(),
  tacticalProfile: tacticalProfileSchema,
  created_at: z.string().min(1),
}).strict().refine(
  (v) => v.philosophy_star_pct + v.philosophy_prime_pct + v.philosophy_academy_pct === 100,
  { message: "Persentase filosofi tidak valid" }
)

export function parseDecodedSavedRow(value: unknown) {
  const parsed = decodedSavedRowSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
