import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { canManageVenue, getSessionUser } from "@/lib/require-platform-admin"

/**
 * Daftar peran staf sebuah venue lengkap dengan nama/email.
 * Hanya platform_admin atau owner/manager venue itu (hak akses tidak dilonggarkan).
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const slug = request.nextUrl.searchParams.get("slug")
  if (!slug) return NextResponse.json({ error: "slug wajib" }, { status: 400 })

  const admin = createAdminClient()
  const { data: venue } = await admin.from("venues").select("id").eq("slug", slug).maybeSingle()
  if (!venue) return NextResponse.json({ error: "Venue tidak ditemukan" }, { status: 404 })
  if (!(await canManageVenue(user.id, venue.id))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { data: roles, error } = await admin.from("venue_roles").select("user_id, role").eq("venue_id", venue.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const out = await Promise.all((roles || []).map(async (r) => {
    const { data: u } = await admin.auth.admin.getUserById(r.user_id)
    const meta = (u?.user?.user_metadata || {}) as Record<string, unknown>
    return { user_id: r.user_id, role: r.role, name: String(meta.full_name || meta.name || ""), email: u?.user?.email || "" }
  }))
  return NextResponse.json({ venueId: venue.id, staff: out })
}
