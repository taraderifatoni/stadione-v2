import type { SupabaseClient } from "@supabase/supabase-js"

/** Server-side source of truth for booking price. Never trust client amounts. */

export interface PromoRow {
  id: string
  venue_id: string
  code: string
  discount_type: "percentage" | "fixed"
  discount_value: number
  min_booking_hours: number | null
  max_usage: number | null
  current_usage: number | null
}

export interface ServerPrice {
  ratePerHour: number
  basePrice: number
  promoDiscount: number
  memberDiscount: number
  finalPrice: number
  promoId: string | null
}

function dayType(date: string): "weekday" | "weekend" {
  // date is YYYY-MM-DD; parse as UTC noon to avoid TZ drift
  const d = new Date(`${date}T12:00:00Z`).getUTCDay()
  return d === 0 || d === 6 ? "weekend" : "weekday"
}

function toMinutes(t: string): number {
  const [h, m] = t.split(":")
  return parseInt(h) * 60 + parseInt(m || "0")
}

export function addHours(start: string, hours: number): string {
  const total = toMinutes(start) + Math.round(hours * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`
}

export async function computeBookingPrice(
  admin: SupabaseClient,
  args: { courtId: string; venueId: string; date: string; startTime: string; hours: number; userId: string; promoCode?: string | null }
): Promise<{ ok: true; price: ServerPrice } | { ok: false; error: string }> {
  const endTime = addHours(args.startTime, args.hours)
  const { data: rules } = await admin
    .from("pricing_rules")
    .select("day_type, time_start, time_end, base_price, member_discount_pct, priority")
    .eq("court_id", args.courtId)
    .eq("is_active", true)

  const dt = dayType(args.date)
  let best: any = null
  for (const r of rules || []) {
    if (r.day_type !== dt) continue
    if (r.time_start && args.startTime < r.time_start) continue
    if (r.time_end && endTime > r.time_end) continue
    if (!best || r.priority > best.priority) best = r
  }
  if (!best || !(Number(best.base_price) > 0)) return { ok: false, error: "Harga untuk slot ini belum diatur" }

  const ratePerHour = Number(best.base_price)
  const basePrice = Math.round(ratePerHour * args.hours)

  // Member discount: active member of this venue
  let memberDiscount = 0
  const { data: member } = await admin
    .from("members").select("id").eq("venue_id", args.venueId).eq("user_id", args.userId).eq("status", "active").limit(1)
  if (member && member.length > 0) {
    memberDiscount = Math.round(basePrice * (Number(best.member_discount_pct || 0) / 100))
  }

  let promoDiscount = 0
  let promoId: string | null = null
  if (args.promoCode && args.promoCode.trim()) {
    const nowIso = new Date().toISOString()
    const { data: promo } = await admin
      .from("promos").select("*")
      .eq("venue_id", args.venueId).eq("code", args.promoCode.trim().toUpperCase())
      .eq("is_active", true).lte("valid_from", nowIso).gte("valid_until", nowIso).maybeSingle()
    const p = promo as PromoRow | null
    if (!p) return { ok: false, error: "Kode promo tidak ditemukan atau sudah kadaluarsa" }
    if (p.max_usage && (p.current_usage || 0) >= p.max_usage) return { ok: false, error: "Kuota promo sudah habis" }
    if (p.min_booking_hours && args.hours < Number(p.min_booking_hours)) {
      return { ok: false, error: `Minimal booking ${p.min_booking_hours} jam untuk promo ini` }
    }
    const raw = p.discount_type === "percentage" ? basePrice * (Number(p.discount_value) / 100) : Number(p.discount_value)
    promoDiscount = Math.min(Math.round(raw), basePrice - memberDiscount)
    promoId = p.id
  }

  const finalPrice = Math.max(0, basePrice - memberDiscount - promoDiscount)
  return { ok: true, price: { ratePerHour, basePrice, promoDiscount, memberDiscount, finalPrice, promoId } }
}
