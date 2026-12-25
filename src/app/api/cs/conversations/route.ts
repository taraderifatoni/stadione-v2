import { NextResponse } from "next/server"
import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"
import { csActor, createConversation, listForStaff, listMine, isStaffActor } from "@/lib/cs/service"
import { sameOrigin } from "@/lib/merch/http"

export const runtime = "nodejs"

/** ?view=mine (default) = percakapan saya; ?view=staff = antrean admin/mitra (scope, problem=1, status). */
export async function GET(req: Request) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const url = new URL(req.url)
  if (url.searchParams.get("view") === "staff") {
    const actor = await csActor(user.id, user.email)
    if (!isStaffActor(actor)) return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 })
    const items = await listForStaff(actor, {
      scope: url.searchParams.get("scope") || undefined,
      problem: url.searchParams.get("problem") === "1",
      status: url.searchParams.get("status") || undefined,
      venueId: /^[0-9a-f-]{36}$/i.test(url.searchParams.get("venueId") ?? "") ? url.searchParams.get("venueId")! : undefined,
    })
    return NextResponse.json({ items })
  }
  return NextResponse.json({ items: await listMine(user.id) })
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Permintaan ditolak" }, { status: 403 })
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { topic?: string; refId?: string | null; message?: string } | null
  const message = (body?.message ?? "").trim()
  if (!body?.topic || message.length < 3 || message.length > 2000) {
    return NextResponse.json({ error: "Tulis pesan 3 sampai 2000 karakter" }, { status: 400 })
  }
  // Batas wajar: 5 percakapan baru per jam per pengguna.
  const since = new Date(Date.now() - 3_600_000).toISOString()
  const { count } = await createAdminClient().from("stadione_cs_conversations")
    .select("id", { count: "exact", head: true }).eq("requester_id", user.id).gte("created_at", since)
  if ((count ?? 0) >= 5) return NextResponse.json({ error: "Anda sudah mengirim beberapa pertanyaan. Lanjutkan di percakapan yang sudah ada." }, { status: 429 })
  const r = await createConversation(user.id, { topic: body.topic, refId: body.refId ?? null, message })
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 })
  return NextResponse.json({ conversation: r.conversation, existing: r.existing })
}
