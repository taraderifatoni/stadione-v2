import type { SupabaseClient } from "@supabase/supabase-js"
import { createClient as createServerSupabase } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { addHours } from "./server-pricing"

export const BOOKING_OPEN_HOUR = 6
export const BOOKING_CLOSE_HOUR = 23 // last booking must end by 23:00
export const MAX_HOURS = 4
/** Unpaid bookings hold the slot this long. Must be longer than DOKU payment_due_date (60 min), otherwise a
 *  customer who pays in minute 31-60 would pay for a booking that was already released. */
export const PENDING_HOLD_MINUTES = 65
export const ACTIVE_STATUSES = ["pending", "paid", "confirmed", "ongoing"]

/** Current date in WIB (UTC+7) as YYYY-MM-DD plus current hour */
export function nowWib(): { date: string; minutes: number } {
  const d = new Date(Date.now() + 7 * 3600 * 1000)
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

export async function getRequestUser(request: Request): Promise<{ id: string; email: string; name: string } | null> {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  const supa = bearer ? createAdminClient() : await createServerSupabase()
  const { data } = bearer ? await supa.auth.getUser(bearer) : await supa.auth.getUser()
  const u = data?.user
  if (!u) return null
  return { id: u.id, email: u.email || "", name: (u.user_metadata?.name as string) || u.email || "Customer" }
}

export function validateRequest(date: string, startTime: string, hours: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Tanggal tidak valid"
  if (!/^\d{2}:00(:00)?$/.test(startTime)) return "Jam mulai harus per jam penuh"
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) return `Durasi 1-${MAX_HOURS} jam`
  const h = parseInt(startTime.slice(0, 2))
  if (h < BOOKING_OPEN_HOUR || h + hours > BOOKING_CLOSE_HOUR) {
    return `Jam operasional ${String(BOOKING_OPEN_HOUR).padStart(2, "0")}:00-${BOOKING_CLOSE_HOUR}:00`
  }
  const now = nowWib()
  if (date < now.date) return "Tanggal sudah lewat"
  if (date === now.date && h * 60 <= now.minutes) return "Jam sudah lewat"
  return null
}

/** Cancel pending bookings whose hold has expired so they free the slot (and exclusion constraint). */
export async function releaseStalePending(admin: SupabaseClient, courtId: string, date: string) {
  const cutoff = new Date(Date.now() - PENDING_HOLD_MINUTES * 60 * 1000).toISOString()
  const { data: slots } = await admin.from("court_slots").select("id").eq("court_id", courtId)
  const ids = (slots || []).map((s: any) => s.id)
  if (!ids.length) return
  await admin.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() })
    .in("court_slot_id", ids).eq("booking_date", date).eq("status", "pending").lt("created_at", cutoff)
}

/** Slots of a court that are free for [startTime, startTime+hours) on date. */
export async function findFreeSlotIds(admin: SupabaseClient, courtId: string, date: string, startTime: string, hours: number): Promise<string[]> {
  const endTime = addHours(startTime, hours)
  const start = startTime.length === 5 ? `${startTime}:00` : startTime
  const { data: slots } = await admin.from("court_slots").select("id").eq("court_id", courtId).order("split_index")
  const ids = (slots || []).map((s: any) => s.id)
  if (!ids.length) return []
  const { data: busy } = await admin.from("bookings").select("court_slot_id, start_time, end_time, status, created_at")
    .in("court_slot_id", ids).eq("booking_date", date).in("status", ACTIVE_STATUSES)
  const cutoff = Date.now() - PENDING_HOLD_MINUTES * 60 * 1000
  const taken = new Set<string>()
  for (const b of busy || []) {
    if (b.status === "pending" && Date.parse(b.created_at) < cutoff) continue
    if (b.start_time < endTime && start < b.end_time) taken.add(b.court_slot_id)
  }
  return ids.filter((id: string) => !taken.has(id))
}

/**
 * Marks a booking confirmed after a verified payment. Also revives a booking that was auto-cancelled
 * while unpaid (paid after the hold expired) if its slot is still free; if the slot was re-booked the
 * DB exclusion constraint refuses and we report "slot_taken" so the payment can be refunded/handled.
 * Increments promo usage only on the first transition.
 */
export async function confirmPaidBooking(admin: SupabaseClient, bookingId: string): Promise<"confirmed" | "already" | "slot_taken" | "error"> {
  const { data: bk, error } = await admin.from("bookings")
    .update({ status: "confirmed", updated_at: new Date().toISOString() })
    .eq("id", bookingId).in("status", ["pending", "cancelled"]).select("promo_id").maybeSingle()
  if (error) {
    if ((error as { code?: string }).code === "23P01") {
      console.error(`[payment] PAID BUT SLOT TAKEN booking=${bookingId}: needs manual refund/rebook`)
      return "slot_taken"
    }
    console.error("[payment] confirm booking failed", error.message)
    return "error"
  }
  if (!bk) return "already"
  if (bk.promo_id) {
    const { data: promo } = await admin.from("promos").select("current_usage").eq("id", bk.promo_id).maybeSingle()
    if (promo) await admin.from("promos").update({ current_usage: (promo.current_usage || 0) + 1 }).eq("id", bk.promo_id)
  }
  return "confirmed"
}
