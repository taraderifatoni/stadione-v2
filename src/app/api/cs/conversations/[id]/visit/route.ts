import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"
import { csActor, canAccess, getConversation, addMessage } from "@/lib/cs/service"
import { sameOrigin, json, fail } from "@/lib/merch/http"
import { isFirstVisitConversation, visitOutcomeMessage } from "@/lib/first-visit"

export const runtime = "nodejs"

/** Tempat (atau admin) menanggapi permintaan kunjungan pertama: konfirmasi, usul waktu lain, atau tolak. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail(403, "Permintaan ditolak")
  const { id } = await params
  const user = await getSessionUser()
  if (!user) return fail(401, "Masuk terlebih dahulu")
  const actor = await csActor(user.id, user.email)
  const conv = await getConversation(id, actor)
  // Hanya tim venue itu sendiri (atau admin platform) yang lolos canAccess; mitra venue lain mendapat 404.
  if (!conv || canAccess(actor, conv) !== "staff" || conv.requester_id === user.id) return fail(404, "Tidak ditemukan")
  if (!isFirstVisitConversation(conv) || !conv.venue_id) return fail(400, "Ini bukan permintaan kunjungan pertama")
  if (conv.status === "resolved") return fail(409, "Permintaan ini sudah selesai")

  const db = createAdminClient()
  const { data: venue } = await db.from("venues").select("name, operating_hours").eq("id", conv.venue_id).maybeSingle()
  if (!venue) return fail(404, "Tempat tidak ditemukan")
  const hours = (venue.operating_hours ?? {}) as { open?: unknown; close?: unknown }
  const body = await req.json().catch(() => null)

  const { data: first } = await db.from("stadione_cs_messages").select("body").eq("conversation_id", id)
    .eq("sender_role", "customer").order("created_at").limit(1).maybeSingle()
  // Bila tempat pernah mengusulkan waktu lain, waktu akhir adalah hasil kesepakatan di percakapan, bukan permintaan awal.
  const { count: suggested } = await db.from("stadione_cs_messages").select("id", { count: "exact", head: true })
    .eq("conversation_id", id).eq("sender_role", "staff").ilike("body", "%mengusulkan waktu lain%")
  const requested = (suggested ?? 0) > 0 ? {} : {
    date: /Tanggal: .*\((\d{4}-\d{2}-\d{2})\)/.exec(first?.body ?? "")?.[1],
    time: /Jam: (\d{2}:\d{2})/.exec(first?.body ?? "")?.[1],
  }
  const m = visitOutcomeMessage(venue.name, { open: hours.open, close: hours.close }, body, requested)
  if (!m.ok) return fail(400, m.error)

  await addMessage(conv, user.id, "staff", m.text)
  if (m.resolve) await db.from("stadione_cs_conversations").update({ status: "resolved", resolved_at: new Date().toISOString() }).eq("id", id)
  return json({ ok: true })
}
