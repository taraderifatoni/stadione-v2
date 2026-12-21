import { handleTeamGet, handleTeamPatch } from "@/lib/merch/actions-core"
import { fail } from "@/lib/merch/http"
import { sessionContext } from "@/lib/merch/roles"
export const runtime = "nodejs"
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  return handleTeamGet(id, ctx.user.id, ctx.isAdmin)
}
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleTeamPatch(req, id)
}
