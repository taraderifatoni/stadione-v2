// Pure slot-selection logic (no imports) so it can be unit tested with node --test.
//
// A court has one or more "lanes" (court_slots.split_index; a splittable court has several parallel lanes).
// Production stores one court_slots row per hour for each lane (start_time/end_time set), so a lane is
// busy when ANY of its rows has an overlapping active booking, not only the row the booking points at.

export type SlotRow = { id: string; split_index: number | null; start_time?: string | null }
export type BusyBooking = { court_slot_id: string; start_time: string; end_time: string; status: string; created_at: string }

const hhmmss = (t: string) => (t.length === 5 ? `${t}:00` : t)

export function pickFreeSlotIds(
  slots: SlotRow[],
  busy: BusyBooking[],
  start: string,
  end: string,
  nowMs: number,
  holdMinutes: number,
): string[] {
  const s = hhmmss(start)
  const e = hhmmss(end)
  const cutoff = nowMs - holdMinutes * 60 * 1000
  const laneOf = new Map<string, number>()
  const lanes = new Map<number, SlotRow[]>()
  for (const row of slots) {
    const lane = row.split_index ?? 0
    laneOf.set(row.id, lane)
    lanes.set(lane, [...(lanes.get(lane) || []), row])
  }
  const takenLanes = new Set<number>()
  for (const b of busy) {
    if (b.status === "pending" && Date.parse(b.created_at) < cutoff) continue
    if (hhmmss(b.start_time) < e && s < hhmmss(b.end_time)) {
      const lane = laneOf.get(b.court_slot_id)
      if (lane !== undefined) takenLanes.add(lane)
    }
  }
  const free: string[] = []
  for (const [lane, rows] of [...lanes.entries()].sort((a, b) => a[0] - b[0])) {
    if (takenLanes.has(lane)) continue
    // Prefer the row that starts at the requested hour so bookings of the same hour share a row (DB exclusion constraint).
    const exact = rows.find((r) => r.start_time && hhmmss(r.start_time) === s)
    const untimed = rows.find((r) => !r.start_time)
    free.push((exact || untimed || rows[0]).id)
  }
  return free
}
