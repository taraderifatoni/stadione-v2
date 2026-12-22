import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

export const runtime = "nodejs"

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 48) || "venue"
}

export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const { data } = await createAdminClient().from("venue_applications").select("*").order("created_at", { ascending: false }).limit(100)
  return NextResponse.json({ applications: data || [] })
}

export async function POST(req: Request) {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const origin = req.headers.get("origin")
  if (!origin || new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "Origin tidak diizinkan" }, { status: 403 })
  const { id, decision } = await req.json().catch(() => ({}))
  if (typeof id !== "string" || !["approved", "rejected"].includes(decision)) return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 })

  const db = createAdminClient()
  const { data: app } = await db.from("venue_applications").select("*").eq("id", id).maybeSingle()
  if (!app) return NextResponse.json({ error: "Pengajuan tidak ditemukan" }, { status: 404 })
  if (app.status !== "pending") return NextResponse.json({ error: "Pengajuan sudah diputuskan" }, { status: 409 })

  let venueId: string | null = null
  if (decision === "approved") {
    const base = slugify(app.venue_name)
    let venue: { id: string } | null = null
    for (let i = 0; i < 5 && !venue; i++) {
      const slug = i === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`
      const { data, error } = await db.from("venues").insert({
        name: app.venue_name, slug, address: app.address, city: app.city, phone: app.contact_phone,
        active_domains: ["booking"], status: "active",
      }).select("id").maybeSingle()
      if (data) venue = data
      else if (!/duplicate|unique/i.test(error?.message || "")) return NextResponse.json({ error: "Gagal membuat venue" }, { status: 500 })
    }
    if (!venue) return NextResponse.json({ error: "Gagal membuat slug venue unik" }, { status: 500 })
    const { error: roleErr } = await db.from("venue_roles").upsert({ user_id: app.applicant_id, venue_id: venue.id, role: "owner" }, { onConflict: "user_id,venue_id" })
    if (roleErr) {
      await db.from("venues").delete().eq("id", venue.id)
      return NextResponse.json({ error: "Gagal memberi peran pemilik" }, { status: 500 })
    }
    venueId = venue.id
  }
  const { error } = await db.from("venue_applications").update({
    status: decision, venue_id: venueId, decided_by: auth.userId, decided_at: new Date().toISOString(),
  }).eq("id", id).eq("status", "pending")
  if (error) return NextResponse.json({ error: "Gagal menyimpan keputusan" }, { status: 500 })
  return NextResponse.json({ ok: true, status: decision, venue_id: venueId })
}
