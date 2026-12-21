import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Guard for /api/admin/* routes that use the service-role client.
 * Returns the signed-in user, or a 401/403 response to send back as is.
 */
export async function getSessionUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("venue_roles")
    .select("role").eq("user_id", userId).eq("role", "platform_admin").limit(1)
  return !!data?.length
}

export async function requirePlatformAdmin(): Promise<{ userId: string } | { response: NextResponse }> {
  const user = await getSessionUser()
  if (!user) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (!(await isPlatformAdmin(user.id))) return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  return { userId: user.id }
}

/** True when the user is platform_admin or owner/manager of the venue. */
export async function canManageVenue(userId: string, venueId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("venue_roles")
    .select("role, venue_id").eq("user_id", userId)
  return !!data?.some(r => r.role === "platform_admin" || (r.venue_id === venueId && (r.role === "owner" || r.role === "manager")))
}
