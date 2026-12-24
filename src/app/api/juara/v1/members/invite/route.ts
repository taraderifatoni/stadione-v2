import { createClient } from "../../../../../../lib/supabase/server.ts"
import { createAdminClient } from "../../../../../../lib/supabase/admin.ts"
import { authzResponse, requireCapability, requireRequestClubScope } from "../../../../../../lib/juara/server/authz.ts"
import { canGrantRole, inviteSchema } from "../../../../../../lib/juara/invite.ts"

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "member.invite")
  if (!auth.ok) return authzResponse(auth)

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const scope = requireRequestClubScope(payload, auth.clubId)
  if (scope) return authzResponse(scope)
  const parsed = inviteSchema.safeParse(payload)
  if (!parsed.success) {
    return Response.json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 })
  }
  if (!canGrantRole(auth.role, parsed.data.role)) {
    return Response.json({ error: "Anda tidak bisa memberi peran ini", code: "FORBIDDEN" }, { status: 403 })
  }

  const admin = createAdminClient()
  const origin = new URL(request.url).origin
  const redirectTo = `${origin}/juara/auth/callback?next=${encodeURIComponent("/juara/reset")}`

  let userId: string | null = null
  const invited = await admin.auth.admin.inviteUserByEmail(parsed.data.email, { redirectTo })
  if (invited.data?.user?.id) {
    userId = invited.data.user.id
  } else {
    // Email sudah punya akun Stadione: cari akunnya (maks 5 halaman x 200).
    for (let page = 1; page <= 5 && !userId; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
      if (error || !data.users.length) break
      userId = data.users.find((u) => u.email?.toLowerCase() === parsed.data.email)?.id ?? null
    }
  }
  if (!userId) {
    return Response.json({ error: "Undangan belum bisa dikirim. Coba lagi.", code: "INVITE_FAILED" }, { status: 502 })
  }

  const { data: result, error } = await admin.rpc("juara_add_member", {
    p_club_id: auth.clubId, p_user_id: userId, p_role: parsed.data.role,
  })
  if (error) return Response.json({ error: "Anggota belum bisa ditambahkan", code: "ADD_FAILED" }, { status: 500 })
  if (result === "OTHER_CLUB") {
    return Response.json({ error: "Email ini sudah tergabung di klub lain", code: "OTHER_CLUB" }, { status: 409 })
  }
  if (result === "ALREADY_MEMBER") {
    return Response.json({ error: "Email ini sudah ada di tim Anda", code: "ALREADY_MEMBER" }, { status: 409 })
  }
  return Response.json({ ok: true }, { status: 201 })
}
