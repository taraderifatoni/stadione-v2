/** End date of a membership that starts on `start` (YYYY-MM-DD or Date), by billing cycle. */
export function membershipEndDate(start: string | Date, cycle: string | null | undefined): string {
  const d = typeof start === "string" ? new Date(`${start}T12:00:00Z`) : new Date(start)
  if (cycle === "monthly") d.setUTCMonth(d.getUTCMonth() + 1)
  else if (cycle === "quarterly") d.setUTCMonth(d.getUTCMonth() + 3)
  else d.setUTCFullYear(d.getUTCFullYear() + 1)
  return d.toISOString().slice(0, 10)
}
