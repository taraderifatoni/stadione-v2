import { handleOrderAction } from "@/lib/merch/actions-core"
import { getOrderView } from "@/lib/merch/orders"
import { fail, json, sameOrigin } from "@/lib/merch/http"
import { sessionContext } from "@/lib/merch/roles"
export const runtime = "nodejs"
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  const view = await getOrderView(id, ctx.user.id)
  if (!view) return fail(404, "Pesanan tidak ditemukan")
  return json({ ok: true, order: view })
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleOrderAction(req, id)
}
