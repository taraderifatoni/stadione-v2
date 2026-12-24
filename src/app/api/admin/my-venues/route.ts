import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSessionUser } from "@/lib/require-platform-admin"

/** Venue yang boleh dikelola pengguna yang sedang masuk (hanya peran milik sendiri). */
export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { data } = await createAdminClient()
    .from("venue_roles").select("role, venues(name, slug)").eq("user_id", user.id)
  const rows = (data || []) as unknown as Array<{ role: string; venues: { name: string; slug: string } | null }>
  return NextResponse.json({
    isPlatformAdmin: rows.some((r) => r.role === "platform_admin"),
    venues: rows
      .filter((r) => r.venues && ["owner", "manager", "staff"].includes(r.role))
      .map((r) => ({ role: r.role, name: r.venues!.name, slug: r.venues!.slug })),
  })
}
