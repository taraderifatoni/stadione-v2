import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"
import { sendNotification } from "@/lib/notification/notify"
import { REJECT_REASONS } from "@/lib/partner/checklist"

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
  const { id, decision, reason } = await req.json().catch(() => ({}))
  if (typeof id !== "string" || !["approved", "rejected"].includes(decision)) return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 })

  const note = typeof reason === "string" && Object.hasOwn(REJECT_REASONS, reason) ? reason : null
  const db = createAdminClient()
  const { data: app } = await db.from("venue_applications").select("*").eq("id", id).maybeSingle()
  if (!app) return NextResponse.json({ error: "Pengajuan tidak ditemukan" }, { status: 404 })
  if (app.status !== "pending") return NextResponse.json({ error: "Pengajuan sudah diputuskan" }, { status: 409 })

  // Klaim dulu secara atomik: hanya satu admin yang bisa memindahkan status dari "pending". Yang kalah mendapat 409
  // dan tidak membuat venue apa pun, jadi dua persetujuan bersamaan tidak menghasilkan dua venue.
  const decidedAt = new Date().toISOString()
  const { data: claimed } = await db.from("venue_applications").update({
    status: decision, decision_note: decision === "rejected" ? note : null, decided_by: auth.userId, decided_at: decidedAt,
  }).eq("id", id).eq("status", "pending").select("id")
  if (!claimed?.length) return NextResponse.json({ error: "Pengajuan sudah diputuskan" }, { status: 409 })
  const release = () => db.from("venue_applications").update({ status: "pending", decision_note: null, decided_by: null, decided_at: null, venue_id: null }).eq("id", id)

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
      else if (!/duplicate|unique/i.test(error?.message || "")) { await release(); return NextResponse.json({ error: "Gagal membuat venue" }, { status: 500 }) }
    }
    if (!venue) { await release(); return NextResponse.json({ error: "Gagal membuat slug venue unik" }, { status: 500 }) }
    const { error: roleErr } = await db.from("venue_roles").upsert({ user_id: app.applicant_id, venue_id: venue.id, role: "owner" }, { onConflict: "user_id,venue_id" })
    if (roleErr) {
      await db.from("venues").delete().eq("id", venue.id)
      await release()
      return NextResponse.json({ error: "Gagal memberi peran pemilik" }, { status: 500 })
    }
    venueId = venue.id
    const { error: linkErr } = await db.from("venue_applications").update({ venue_id: venueId }).eq("id", id)
    if (linkErr) return NextResponse.json({ error: "Venue dibuat tetapi gagal ditautkan ke pengajuan. Hubungi tim teknis." }, { status: 500 })
  }
  // Kabar ke pendaftar. Gagal kirim tidak membatalkan keputusan; status tetap terlihat di halaman pengajuan.
  try {
    if (decision === "approved" && venueId) {
      const { data: v } = await db.from("venues").select("slug").eq("id", venueId).maybeSingle()
      await sendNotification({
        userId: app.applicant_id, type: "venue.approved", title: "Venue kamu disetujui",
        body: `${app.venue_name} sudah terdaftar di Stadione. Tambah lapangan dan harga supaya pemain bisa mulai memesan.`,
        link: v ? `/admin/w/${v.slug}/courts` : "/mitra/venue", metadata: { venue_id: venueId },
      })
    } else if (decision === "rejected") {
      await sendNotification({
        userId: app.applicant_id, type: "venue.rejected", title: "Pendaftaran venue belum disetujui",
        body: note ? REJECT_REASONS[note] : "Pendaftaran belum bisa kami setujui. Kamu bisa mengirim ulang dengan data yang diperbarui.", link: "/mitra/venue",
      })
    }
  } catch { /* abaikan */ }
  return NextResponse.json({ ok: true, status: decision, venue_id: venueId })
}
