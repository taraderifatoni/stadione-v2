import { NextResponse } from "next/server"
import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

/** Booking dan pesanan jersey milik pengguna, untuk dipilih (bukan diketik) saat meminta bantuan. */
export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const db = createAdminClient()
  const [{ data: b }, { data: o }] = await Promise.all([
    db.from("bookings").select("id, booking_date, start_time, status, venues(name)").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(10),
    db.from("merch_orders").select("id, invoice, state, created_at").eq("buyer_id", user.id)
      .neq("state", "quoted").order("created_at", { ascending: false }).limit(10),
  ])
  return NextResponse.json({
    bookings: (b ?? []).map((x) => ({ id: x.id, label: `${(x.venues as unknown as { name?: string } | null)?.name ?? "Venue"} · ${x.booking_date} ${String(x.start_time).slice(0, 5)}`, status: x.status })),
    orders: (o ?? []).map((x) => ({ id: x.id, label: `Jersey ${(x.invoice ?? "").slice(-6)} · ${new Date(x.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}`, status: x.state })),
  })
}
