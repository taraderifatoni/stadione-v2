/**
 * bookings tidak punya court_id. Nama lapangan lewat court_slots -> courts.
 * Helper ini membentuk ulang baris agar halaman tetap membaca row.courts.name.
 */
type CourtRel = { name?: string | null } | Array<{ name?: string | null }> | null

export function withCourtName<T extends { court_slots?: unknown }>(row: T): Omit<T, "court_slots"> & { courts: { name?: string | null } | null } {
  const slot = row.court_slots as { courts?: CourtRel } | Array<{ courts?: CourtRel }> | null | undefined
  const one = Array.isArray(slot) ? slot[0] : slot
  const courts = one?.courts
  const court = Array.isArray(courts) ? courts[0] ?? null : courts ?? null
  const { court_slots: _drop, ...rest } = row
  void _drop
  return { ...(rest as Omit<T, "court_slots">), courts: court }
}
