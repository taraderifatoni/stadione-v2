import { NextResponse } from "next/server"
import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"
import { csActor, canAccess, getConversation, addMessage } from "@/lib/cs/service"
import { sameOrigin } from "@/lib/merch/http"

export const runtime = "nodejs"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Permintaan ditolak" }, { status: 403 })
  const { id } = await params
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const actor = await csActor(user.id, user.email)
  const conv = await getConversation(id, actor)
  const role = conv && canAccess(actor, conv)
  if (!conv || !role) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 })
  const body = (await req.json().catch(() => null)) as { body?: string } | null
  const text = (body?.body ?? "").trim()
  if (!text || text.length > 2000) return NextResponse.json({ error: "Tulis pesan 1 sampai 2000 karakter" }, { status: 400 })
  const since = new Date(Date.now() - 3_600_000).toISOString()
  const { count } = await createAdminClient().from("stadione_cs_messages")
    .select("id", { count: "exact", head: true }).eq("sender_id", user.id).gte("created_at", since)
  if ((count ?? 0) >= 40) return NextResponse.json({ error: "Terlalu banyak pesan, coba lagi nanti" }, { status: 429 })
  await addMessage(conv, user.id, role, text)
  return NextResponse.json({ ok: true })
}
