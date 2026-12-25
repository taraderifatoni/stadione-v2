import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSessionUser, requirePlatformAdmin } from "@/lib/require-platform-admin"
import { normalize, redact } from "@/lib/cs/guide/engine"
import { sameOrigin } from "@/lib/merch/http"

export const runtime = "nodejs"

/** Pelanggan (login atau tidak) melaporkan pertanyaan yang tidak terjawab. Teks dibersihkan dulu dan jumlahnya dibatasi. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Permintaan ditolak" }, { status: 403 })
  const b = (await req.json().catch(() => null)) as { text?: string; kind?: string; intent?: string } | null
  const text = redact(String(b?.text ?? "").trim())
  if (!text || !["no_answer", "not_helpful"].includes(String(b?.kind))) return NextResponse.json({ error: "Tidak valid" }, { status: 400 })
  const user = await getSessionUser()
  const db = createAdminClient()
  const since = new Date(Date.now() - 3_600_000).toISOString()
  // Batas per jam: 20 per pengguna, atau 100 untuk semua pengunjung tanpa login.
  let q = db.from("stadione_cs_guide_misses").select("id", { count: "exact", head: true }).gte("created_at", since)
  q = user ? q.eq("user_id", user.id) : q.is("user_id", null)
  const { count } = await q
  if ((count ?? 0) >= (user ? 20 : 100)) return NextResponse.json({ ok: true })
  await db.from("stadione_cs_guide_misses").insert({ user_id: user?.id ?? null, text, kind: b!.kind, intent: typeof b?.intent === "string" ? b.intent.slice(0, 40) : null })
  return NextResponse.json({ ok: true })
}

/** Untuk tim: pertanyaan yang sama dikelompokkan, yang paling sering muncul di atas. */
export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const { data } = await createAdminClient().from("stadione_cs_guide_misses").select("text, kind, created_at")
    .order("created_at", { ascending: false }).limit(1000)
  const groups = new Map<string, { text: string; count: number; notHelpful: number; last: string }>()
  for (const r of data ?? []) {
    const key = normalize(r.text).join(" ") || r.text
    const g = groups.get(key) ?? { text: r.text, count: 0, notHelpful: 0, last: r.created_at }
    g.count++; if (r.kind === "not_helpful") g.notHelpful++
    groups.set(key, g)
  }
  return NextResponse.json({ items: [...groups.values()].sort((a, b) => b.count - a.count || +new Date(b.last) - +new Date(a.last)).slice(0, 100) })
}
