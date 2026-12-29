import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

/** GET /api/academy/seats?programId=... — sisa tempat nyata (lunas/aktif + tahanan bayar yang belum kedaluwarsa). Tanpa batas = tidak ditampilkan. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("programId") || ""
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Program tidak valid" }, { status: 400 })
  const admin = createAdminClient()
  const { data: p } = await admin.from("programs").select("max_students, is_active").eq("id", id).maybeSingle()
  if (!p || !p.is_active) return NextResponse.json({ error: "Program tidak tersedia" }, { status: 404 })
  if (!p.max_students) return NextResponse.json({ max: null, remaining: null, full: false })
  const { data: taken } = await admin.rpc("academy_seats_taken", { p_program: id })
  const remaining = Math.max(0, p.max_students - Number(taken ?? 0))
  return NextResponse.json({ max: p.max_students, remaining, full: remaining === 0 }, { headers: { "Cache-Control": "no-store" } })
}
