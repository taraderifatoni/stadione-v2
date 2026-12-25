import { NextResponse } from "next/server"
import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"
import { csActor, canAccess, getConversation, readerDb, refContext, requesterNames } from "@/lib/cs/service"
import { sameOrigin } from "@/lib/merch/http"

export const runtime = "nodejs"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const actor = await csActor(user.id, user.email)
  const conv = await getConversation(id, actor)
  const role = conv && canAccess(actor, conv)
  if (!conv || !role) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 })
  const { data: messages } = await (await readerDb(actor)).from("stadione_cs_messages")
    .select("id, sender_role, body, created_at").eq("conversation_id", id).order("created_at")
  return NextResponse.json({ conversation: conv, messages: messages ?? [], viewer: role, context: await refContext(conv), requesterName: role === "staff" ? ((await requesterNames([conv.requester_id])).get(conv.requester_id) ?? "Pelanggan") : undefined })
}

/** action: resolve | reopen (pelanggan atau staf), csat (pelanggan, 1-5), assign (staf, ke diri sendiri). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Permintaan ditolak" }, { status: 403 })
  const { id } = await params
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const actor = await csActor(user.id, user.email)
  const conv = await getConversation(id, actor)
  const role = conv && canAccess(actor, conv)
  if (!conv || !role) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 })
  const body = (await req.json().catch(() => null)) as { action?: string; csat?: number } | null
  const db = createAdminClient()
  const upd = (p: Record<string, unknown>) => db.from("stadione_cs_conversations").update(p).eq("id", id)
  switch (body?.action) {
    case "resolve": await upd({ status: "resolved", resolved_at: new Date().toISOString() }); break
    case "reopen": await upd({ status: "open", resolved_at: null }); break
    case "assign":
      if (role !== "staff") return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 })
      await upd({ assigned_to: user.id }); break
    case "csat":
      if (role !== "customer" || conv.status !== "resolved" || !Number.isInteger(body.csat) || body.csat! < 1 || body.csat! > 5)
        return NextResponse.json({ error: "Penilaian tidak valid" }, { status: 400 })
      await upd({ csat: body.csat }); break
    default: return NextResponse.json({ error: "Aksi tidak dikenal" }, { status: 400 })
  }
  return NextResponse.json({ ok: true })
}
