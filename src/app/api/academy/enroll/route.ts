import { NextRequest, NextResponse } from "next/server"
import { createDokuPayment, getAppPublicUrl } from "@/lib/doku/client"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/booking/server-booking"
import { ageGroupFromBirthDate, validateEnrollInput } from "@/lib/academy-enroll"

/**
 * POST /api/academy/enroll — daftar anak ke program akademi.
 * Harga selalu dibaca dari database. Anak dan pendaftaran dibuat di server (service role).
 */
export async function POST(request: NextRequest) {
  const user = await getRequestUser(request)
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }

  const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)
  const v = validateEnrollInput(body, today)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const input = v.value
  const admin = createAdminClient()

  const { data: program } = await admin.from("programs")
    .select("id, name, price, max_students, is_active, academy_id, academies(venue_id)")
    .eq("id", input.programId).maybeSingle()
  if (!program || !program.is_active) return NextResponse.json({ error: "Program tidak tersedia" }, { status: 404 })
  const venueId = (program as any).academies?.venue_id as string | undefined
  if (!venueId) return NextResponse.json({ error: "Akademi tidak valid" }, { status: 404 })

  // Anak yang sama (nama + tanggal lahir) milik orang tua ini dipakai ulang, bukan diduplikasi.
  const { data: links } = await admin.from("student_parents").select("student_id").eq("parent_user_id", user.id)
  const ids = (links || []).map((l: any) => l.student_id)
  let studentId: string | null = null
  let createdNow = false
  if (ids.length) {
    const { data: existing } = await admin.from("students").select("id")
      .in("id", ids).eq("academy_id", program.academy_id).eq("birth_date", input.birthDate)
      .ilike("name", input.childName).limit(1)
    studentId = existing?.[0]?.id || null
  }
  if (!studentId) {
    const { data: s, error: se } = await admin.from("students").insert({
      academy_id: program.academy_id, user_id: null, name: input.childName, birth_date: input.birthDate,
      gender: input.gender, age_group: ageGroupFromBirthDate(input.birthDate, today), status: "active",
    }).select("id").single()
    if (se || !s) return NextResponse.json({ error: "Gagal menyimpan data anak" }, { status: 500 })
    studentId = s.id
    createdNow = true
    const { error: le } = await admin.from("student_parents").insert({
      student_id: studentId, parent_user_id: user.id, relationship: input.relationship, is_primary: true,
    })
    if (le) { await admin.from("students").delete().eq("id", studentId); return NextResponse.json({ error: "Gagal menyimpan data anak" }, { status: 500 }) }
  }

  const { data: dup } = await admin.from("enrollments").select("id, status").eq("student_id", studentId).eq("program_id", program.id)
    .in("status", ["unpaid", "paid", "active"]).maybeSingle()
  if (dup && dup.status !== "unpaid") return NextResponse.json({ error: "Anak sudah terdaftar di program ini" }, { status: 409 })

  // Kuota hanya dicek untuk pendaftaran baru (bukan untuk melanjutkan pembayaran yang sudah ada).
  if (!dup && program.max_students) {
    const { count } = await admin.from("enrollments").select("id", { count: "exact", head: true })
      .eq("program_id", program.id).in("status", ["unpaid", "paid", "active"])
    if ((count || 0) >= program.max_students) {
      if (createdNow) await admin.from("students").delete().eq("id", studentId) // jangan tinggalkan data anak tanpa pendaftaran
      return NextResponse.json({ error: "Kuota program penuh" }, { status: 409 })
    }
  }

  const amount = Number(program.price)
  const free = !(amount > 0)
  let enrollmentId = dup?.id as string | undefined
  if (!enrollmentId) {
    const { data: en, error: ee } = await admin.from("enrollments").insert({
      student_id: studentId, program_id: program.id,
      status: free ? "active" : "unpaid", payment_status: free ? "paid" : "unpaid",
    }).select("id").single()
    if (ee || !en) return NextResponse.json({ error: "Gagal membuat pendaftaran" }, { status: 500 })
    enrollmentId = en.id
  }
  if (free) return NextResponse.json({ success: true, free: true, enrollment_id: enrollmentId })
  if (amount < 10000) return NextResponse.json({ error: "Nominal pembayaran tidak valid" }, { status: 400 })

  try {
    const invoice = `STD-${enrollmentId!.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
    const { error: pe } = await admin.from("payment_records").insert({
      user_id: user.id, venue_id: venueId, reference_type: "enrollment", reference_id: enrollmentId,
      amount, status: "pending", doku_invoice_id: invoice,
    })
    if (pe) return NextResponse.json({ error: "Gagal membuat catatan pembayaran" }, { status: 500 })
    const result = await createDokuPayment({
      amount, invoiceNumber: invoice, itemName: `Akademi: ${program.name}`.slice(0, 100),
      customerName: user.name, customerEmail: user.email, callbackUrl: `${getAppPublicUrl()}/academy`,
    })
    return NextResponse.json({ success: true, enrollment_id: enrollmentId, payment_url: result.payment_url, invoice, amount })
  } catch (e: any) {
    console.error("[academy/enroll]", e?.message)
    return NextResponse.json({ error: "Gagal membuat pembayaran" }, { status: 502 })
  }
}
