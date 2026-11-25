import { requireCapability } from "../../../../../../lib/juara/server/authz.ts"
import { detailForRole } from "../../../../../../lib/juara/saved-snapshot.ts"
import type { JuaraRole } from "../../../../../../lib/juara/rbac.ts"
import { productionSavedReader, type SavedReader } from "../../../../../../lib/juara/saved-reader.ts"

type AuthorizeResult =
  | { ok: true; userId: string; clubId: string; role: string; email?: string | null }
  | { ok: false; status: 401 | 403 | 500; error: string; code: string }

export interface DetailDeps { authorize: () => Promise<AuthorizeResult>; reader?: SavedReader }

export function makeDetailGET(deps: DetailDeps) {
  return async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await deps.authorize()
    if (!auth.ok) return Response.json({ error: auth.error, code: auth.code }, { status: auth.status })
    const { id } = await ctx.params
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return Response.json({ error: "ID playbook tidak valid", code: "INVALID_ID" }, { status: 400 })
    }
    const read = deps.reader || productionSavedReader
    let snapshot
    try { snapshot = await read(auth.clubId, id) }
    catch { return Response.json({ error: "Gagal membaca snapshot tersimpan" }, { status: 500 }) }
    if (!snapshot) {
      return Response.json({ error: "Playbook tersimpan tidak ditemukan", code: "SNAPSHOT_NOT_FOUND" }, { status: 404 })
    }
    return Response.json({
      ok: true,
      snapshot: detailForRole(snapshot.snapshot, auth.role as JuaraRole),
      currentClubContext: snapshot.currentClub,
    })
  }
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return makeDetailGET({
    authorize: async () => {
      const { createClient } = await import("../../../../../../lib/supabase/server.ts")
      const auth = await requireCapability(await createClient(), "playbook.read")
      if (!auth.ok) return auth
      return { ok: true, userId: auth.userId, clubId: auth.clubId, role: auth.role }
    },
  })(request, ctx)
}
