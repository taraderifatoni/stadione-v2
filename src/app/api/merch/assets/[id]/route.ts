import { handleAssetGet } from "@/lib/merch/assets-api"
import { sessionContext } from "@/lib/merch/roles"
export const runtime = "nodejs"
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await sessionContext()
  return handleAssetGet(id, ctx?.user.id ?? null, !!ctx?.isAdmin)
}
