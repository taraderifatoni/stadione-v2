import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"
import { createConversation } from "@/lib/cs/service"
import { sameOrigin, json, fail } from "@/lib/merch/http"
import { firstVisitConfig, firstVisitMessage, validateFirstVisit } from "@/lib/first-visit"

export const runtime = "nodejs"

/** POST: permintaan booking kunjungan pertama. Masuk ke kotak masuk CS admin; tidak ada data yang dikirim ke tempatnya dan tidak ada pembayaran. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Permintaan ditolak")
  const user = await getSessionUser()
  if (!user) return fail(401, "Masuk terlebih dahulu")
  const body = await req.json().catch(() => null)
  const slug = typeof body?.venueSlug === "string" ? body.venueSlug : ""
  const cfg = firstVisitConfig(slug)
  if (!cfg) return fail(404, "Tempat ini belum menerima permintaan kunjungan pertama")

  const db = createAdminClient()
  const { data: venue } = await db.from("venues").select("id, name, operating_hours, status").eq("slug", slug).maybeSingle()
  if (!venue || venue.status !== "active") return fail(404, "Tempat tidak ditemukan")
  const hours = (venue.operating_hours ?? {}) as { open?: unknown; close?: unknown }

  const v = validateFirstVisit(cfg, { open: hours.open, close: hours.close }, body)
  if (!v.ok) return fail(400, v.error)

  // Batas wajar: 3 permintaan yang masih terbuka per pengguna per tempat.
  const { count } = await db.from("stadione_cs_conversations").select("id", { count: "exact", head: true })
    .eq("requester_id", user.id).eq("venue_id", venue.id).eq("topic", "member").neq("status", "resolved")
  if ((count ?? 0) >= 3) return fail(429, "Anda sudah punya beberapa permintaan yang menunggu konfirmasi")

  const r = await createConversation(user.id, {
    topic: "member", message: firstVisitMessage(venue.name, v.value),
    venueId: venue.id, subject: `Kunjungan pertama ${venue.name} · ${v.value.kind}`,
  })
  if ("error" in r) return fail(400, r.error ?? "Gagal membuat permintaan")
  return json({ ok: true, conversationId: r.conversation.id })
}
