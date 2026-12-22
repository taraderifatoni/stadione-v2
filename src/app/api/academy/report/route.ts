import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/booking/server-booking"
import { buildScores, isValidPeriod, totalScore } from "@/lib/academy-report"

const WRITER_ROLES = ["owner", "manager", "coach", "platform_admin"]

async function authorize(request: NextRequest, studentId: string) {
  const user = await getRequestUser(request)
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (!/^[0-9a-f-]{36}$/i.test(studentId || "")) return { error: NextResponse.json({ error: "Murid tidak valid" }, { status: 400 }) }
  const admin = createAdminClient()
  const { data: st } = await admin.from("students").select("id, academy_id, academies(venue_id)").eq("id", studentId).maybeSingle()
  const venueId = (st as any)?.academies?.venue_id
  if (!st || !venueId) return { error: NextResponse.json({ error: "Murid tidak ditemukan" }, { status: 404 }) }
  const { data: roles } = await admin.from("venue_roles").select("role").eq("venue_id", venueId).eq("user_id", user.id).in("role", WRITER_ROLES).limit(1)
  if (!roles?.length) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  return { user, admin }
}

/** GET /api/academy/report?studentId=...&period=2026-Q4 — raport (termasuk draf) untuk staf. */
export async function GET(request: NextRequest) {
  const studentId = request.nextUrl.searchParams.get("studentId") || ""
  const period = request.nextUrl.searchParams.get("period") || ""
  const a = await authorize(request, studentId)
  if ("error" in a) return a.error
  if (!isValidPeriod(period)) return NextResponse.json({ error: "Periode tidak valid" }, { status: 400 })
  const { data } = await a.admin!.from("report_cards").select("*").eq("student_id", studentId).eq("period", period).maybeSingle()
  return NextResponse.json({ report: data || null })
}

/** POST /api/academy/report — simpan draf atau terbitkan raport. Raport terbit tidak diubah lagi. */
export async function POST(request: NextRequest) {
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  const a = await authorize(request, body?.studentId)
  if ("error" in a) return a.error
  if (!isValidPeriod(body?.period)) return NextResponse.json({ error: "Periode tidak valid" }, { status: 400 })
  const scores = buildScores(body?.scores)
  if (!scores) return NextResponse.json({ error: "Semua nilai wajib diisi (1-5)" }, { status: 400 })
  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 1000) : ""
  const publish = body?.publish === true

  const { data: existing } = await a.admin!.from("report_cards").select("id, status").eq("student_id", body.studentId).eq("period", body.period).maybeSingle()
  if (existing?.status === "published") return NextResponse.json({ error: "Raport sudah terbit dan tidak bisa diubah" }, { status: 409 })

  const now = new Date().toISOString()
  const row = {
    student_id: body.studentId, period: body.period, scores, total_score: totalScore(scores),
    coach_notes: notes || null, coach_id: a.user!.id, updated_at: now,
    status: publish ? "published" : "draft", published_at: publish ? now : null,
  }
  const { data, error } = existing
    ? await a.admin!.from("report_cards").update(row).eq("id", existing.id).select("id, status, total_score").single()
    : await a.admin!.from("report_cards").insert(row).select("id, status, total_score").single()
  if (error) return NextResponse.json({ error: "Gagal menyimpan raport" }, { status: 500 })
  return NextResponse.json({ success: true, report: data })
}
