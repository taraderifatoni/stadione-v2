export const REPORT_CATEGORIES = [
  { key: "teknik", name: "Teknik", weight: 30 },
  { key: "fisik", name: "Fisik", weight: 25 },
  { key: "taktik", name: "Taktik", weight: 20 },
  { key: "mental", name: "Mental", weight: 25 },
] as const

export const SCORE_LABELS: Record<number, string> = { 1: "Perlu banyak latihan", 2: "Berkembang", 3: "Cukup baik", 4: "Baik", 5: "Sangat baik" }

/** Periode per kuartal, mis. "2026-Q4". Mulai dari kuartal berjalan, mundur n kuartal. */
export function recentPeriods(today: string, n = 6): { value: string; label: string }[] {
  let y = Number(today.slice(0, 4))
  let q = Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1
  const out: { value: string; label: string }[] = []
  for (let i = 0; i < n; i++) {
    out.push({ value: `${y}-Q${q}`, label: `Kuartal ${q} ${y}` })
    q -= 1
    if (q === 0) { q = 4; y -= 1 }
  }
  return out
}

export function isValidPeriod(p: unknown): p is string {
  return typeof p === "string" && /^\d{4}-Q[1-4]$/.test(p)
}

export type ScoreEntry = { key: string; name: string; weight: number; score: number }

export function buildScores(raw: any): ScoreEntry[] | null {
  const entries: ScoreEntry[] = []
  for (const c of REPORT_CATEGORIES) {
    const n = Number(raw?.[c.key])
    if (!Number.isInteger(n) || n < 1 || n > 5) return null
    entries.push({ key: c.key, name: c.name, weight: c.weight, score: n })
  }
  return entries
}

export function totalScore(scores: ScoreEntry[]): number {
  const t = scores.reduce((s, c) => s + c.score * c.weight, 0) / scores.reduce((s, c) => s + c.weight, 0)
  return Math.round(t * 10) / 10
}
