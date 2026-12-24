import { NextResponse } from "next/server"
import { requireWorkerSecret } from "@/lib/worker-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendNotification } from "@/lib/notification/notify"

export async function GET(request: Request) {
  const denied = requireWorkerSecret(request)
  if (denied) return denied
  const supabase = createAdminClient()
  // Tomorrow in WIB (UTC+7), confirmed bookings only: old or past bookings never match.
  const tomorrow = new Date(Date.now() + 7 * 3600000 + 86400000).toISOString().split("T")[0]
  const { data: bookings } = await supabase.from("bookings").select("id, user_id, booking_date, start_time, end_time")
    .eq("status", "confirmed").eq("booking_date", tomorrow)

  // Idempotent: at most one reminder per booking per day, even if the timer runs more than once.
  const since = new Date(Date.now() - 20 * 3600000).toISOString()
  let reminded = 0
  for (const b of bookings || []) {
    if (!b.user_id) continue
    const { data: already } = await supabase.from("notifications").select("id")
      .eq("user_id", b.user_id).eq("type", "booking.reminder").gte("created_at", since)
      .ilike("body", `%${String(b.start_time).slice(0, 5)}%`).limit(1)
    if (already?.length) continue
    await sendNotification({ userId: b.user_id, type: "booking.reminder", title: "Reminder Booking Besok", body: `Booking Anda besok pukul ${String(b.start_time).slice(0, 5)} - ${String(b.end_time).slice(0, 5)}`, channels: ["in_app", "push"] })
    reminded++
  }
  return NextResponse.json({ reminded })
}
