import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { isVerified } from "@/lib/auth/verification"
import { getSessionUser } from "@/lib/require-platform-admin"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"

export const runtime = "nodejs"

const VENUE_SPORTS = ["Futsal", "Sepak bola", "Mini soccer", "Badminton", "Basket", "Voli", "Tenis", "Padel", "Renang", "Gym / fitness", "Lainnya"]

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin")
  if (!origin) return false
  try {
    const o = new URL(origin)
    const host = req.headers.get("host")
    return o.host === host || o.origin === (process.env.NEXT_PUBLIC_SITE_URL || "")
  } catch { return false }
}

/** The caller's own applications (never anyone else's). */
export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const { data } = await createAdminClient().from("venue_applications")
    .select("id,venue_name,city,status,created_at,decision_note,venues(slug)").eq("applicant_id", user.id).order("created_at", { ascending: false }).limit(10)
  const rows = (data || []) as unknown as Array<Record<string, unknown> & { venues: { slug: string } | { slug: string }[] | null }>
  const applications = rows.map(({ venues, ...r }) => {
    const v = Array.isArray(venues) ? venues[0] : venues
    return { ...r, venue_slug: v?.slug ?? null }
  })
  return NextResponse.json({ applications })
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan" }, { status: 403 })
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  if (!isVerified(user)) return NextResponse.json({ error: "Verifikasi email Anda dulu sebelum mendaftar sebagai pengelola" }, { status: 403 })

  let b: Record<string, unknown>
  try { b = await req.json() } catch { return NextResponse.json({ error: "JSON tidak valid" }, { status: 400 }) }

  const name = String(b.venue_name || "").trim()
  const sports = Array.isArray(b.sports) ? (b.sports as unknown[]).filter((s): s is string => typeof s === "string" && VENUE_SPORTS.includes(s)) : []
  const province = PROVINCES.find(p => p.name === b.province)
  const city = String(b.city || "")
  const phone = String(b.contact_phone || "").replace(/[^0-9+]/g, "")
  const address = String(b.address || "").trim().slice(0, 300)
  const courts = b.court_count === undefined || b.court_count === "" ? null : Number(b.court_count)
  if (name.length < 2 || name.length > 120) return NextResponse.json({ error: "Nama venue 2-120 karakter" }, { status: 400 })
  if (!sports.length) return NextResponse.json({ error: "Pilih minimal satu olahraga" }, { status: 400 })
  if (!province || !(REGENCIES[province.code] || []).includes(city)) return NextResponse.json({ error: "Pilih provinsi dan kota dari daftar" }, { status: 400 })
  if (phone.length < 8 || phone.length > 20) return NextResponse.json({ error: "Nomor WhatsApp tidak valid" }, { status: 400 })
  if (courts !== null && (!Number.isInteger(courts) || courts < 1 || courts > 500)) return NextResponse.json({ error: "Jumlah lapangan 1-500" }, { status: 400 })

  const db = createAdminClient()
  const { count } = await db.from("venue_applications").select("id", { count: "exact", head: true })
    .eq("applicant_id", user.id).eq("status", "pending")
  if ((count || 0) >= 3) return NextResponse.json({ error: "Anda masih punya 3 pengajuan yang menunggu. Tunggu keputusan tim Stadione." }, { status: 429 })

  const { data, error } = await db.from("venue_applications").insert({
    applicant_id: user.id, venue_name: name, sports, province: province.name, city,
    address: address || null, contact_phone: phone, has_booking_system: b.has_booking_system === true, court_count: courts,
  }).select("id,status").single()
  if (error || !data) return NextResponse.json({ error: "Gagal menyimpan pengajuan" }, { status: 500 })
  return NextResponse.json({ ok: true, application: data }, { status: 201 })
}
