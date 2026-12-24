import { createClient } from "../../../../../lib/supabase/server.ts"
import { createAdminClient } from "../../../../../lib/supabase/admin.ts"
import { authzResponse, requireCapability } from "../../../../../lib/juara/server/authz.ts"

export async function GET() {
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "member.invite")
  if (!auth.ok) return authzResponse(auth)

  const { data, error } = await createAdminClient().rpc("juara_list_members", { p_club_id: auth.clubId })
  if (error) return Response.json({ error: "Daftar tim belum bisa dimuat", code: "READ_FAILED" }, { status: 500 })

  const members = (data ?? []).map((m: { email: string; role: string; last_sign_in_at: string | null }) => ({
    email: m.email,
    role: m.role,
    status: m.last_sign_in_at ? "active" : "invited",
  }))
  return Response.json({ members })
}
