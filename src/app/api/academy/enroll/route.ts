import { NextRequest, NextResponse } from "next/server"
import { createDokuPayment, getAppPublicUrl } from "@/lib/doku/client"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/booking/server-booking"
import { termsFor } from "@/lib/academy-terms"
import { ageGroupFromBirthDate, parseAgeRange, validateEnrollInput } from "@/lib/academy-enroll"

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
  if (typeof body?.programId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.programId)) return NextResponse.json({ error: "Program tidak valid" }, { status: 400 })
  const admin = createAdminClient()

  const { data: program } = await admin.from("programs")
    .select("id, name, price, max_students, is_active, academy_id, age_group, terms_version, price_on_request, academies(venue_id, interest_only, venues(status))")
    .eq("id", body.programId).maybeSingle()
  if (!program || !program.is_active) return NextResponse.json({ error: "Program tidak tersedia" }, { status: 404 })
  const venueId = (program as any).academies?.venue_id as string | undefined
  if (!venueId) return NextResponse.json({ error: "Akademi tidak valid" }, { status: 404 })
  if ((program as any).academies?.venues?.status !== "active") return NextResponse.json({ error: "Program tidak tersedia" }, { status: 404 })

  // Biaya ditentukan admin (menyesuaikan usia): tidak ada pendaftaran atau tagihan dari halaman publik, apa pun status saklar bayar.
  if ((program as any).price_on_request) {
    return NextResponse.json({ error: "Biaya program ini ditentukan admin. Pakai tombol Chat admin untuk biaya." }, { status: 409 })
  }

  // Aturan usia mengikuti rentang program ("11-17+" = 11 tahun ke atas); dicek di server, bukan hanya di formulir.
  const range = parseAgeRange((program as any).age_group)
  const interestOnly = !!(program as any).academies?.interest_only
  const v = validateEnrollInput(body, today, range, { interest: interestOnly })
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  const input = v.value

  // Akademi yang belum membuka pembayaran online: simpan minat saja, tanpa kursi dan tanpa tagihan.
  if ((program as any).academies?.interest_only) {
    const { error: ie } = await admin.from("academy_interests").insert({
      program_id: program.id, parent_user_id: user.id, child_name: input.childName,
      birth_date: input.birthDate, gender: input.gender, relationship: input.relationship,
      filler: input.filler, contact_phone: input.contactWhatsapp ?? null, guardian_name: input.guardianName ?? null,
    })
    if (ie && ie.code !== "23505") return NextResponse.json({ error: "Gagal menyimpan pendaftaran minat" }, { status: 500 })
    return NextResponse.json({ success: true, interest: true })
  }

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
      gender: input.gender, age_group: ageGroupFromBirthDate(input.birthDate, today, range), status: "active",
    }).select("id").single()
    if (se || !s) return NextResponse.json({ error: "Gagal menyimpan data anak" }, { status: 500 })
    studentId = s.id
    createdNow = true
    const { error: le } = await admin.from("student_parents").insert({
      student_id: studentId, parent_user_id: user.id, relationship: input.relationship, is_primary: true,
    })
    if (le) { await admin.from("students").delete().eq("id", studentId); return NextResponse.json({ error: "Gagal menyimpan data anak" }, { status: 500 }) }
  }

  // Syarat pembatalan wajib disetujui sebelum membayar; versi yang disetujui disimpan di pendaftaran.
  const terms = termsFor((program as any).terms_version)
  if (terms && Number(program.price) > 0 && body.acceptTerms !== true) {
    return NextResponse.json({ error: "Setujui syarat pembatalan dulu" }, { status: 400 })
  }

  const amount = Number(program.price)
  const free = !(amount > 0)
  // Kursi dipesan atomik di database (kunci baris program) supaya dua orang tua tidak mendapat kursi terakhir bersamaan.
  const { data: enrollmentId, error: re } = await admin.rpc("academy_reserve_seat", { p_student: studentId, p_program: program.id, p_free: free })
  if (re || !enrollmentId) {
    if (createdNow) await admin.from("students").delete().eq("id", studentId) // jangan tinggalkan data anak tanpa pendaftaran
    const m = re?.message || ""
    if (m.includes("program_full")) return NextResponse.json({ error: "Kuota program penuh" }, { status: 409 })
    if (m.includes("already_enrolled")) return NextResponse.json({ error: "Anak sudah terdaftar di program ini" }, { status: 409 })
    if (m.includes("program_unavailable")) return NextResponse.json({ error: "Program tidak tersedia" }, { status: 404 })
    return NextResponse.json({ error: "Gagal membuat pendaftaran" }, { status: 500 })
  }
  await admin.from("enrollments").update({
    contact_phone: input.contactWhatsapp ?? null,
    ...(terms && !free ? { terms_version: terms.version, terms_accepted_at: new Date().toISOString() } : {}),
  }).eq("id", enrollmentId as string)
  if (free) return NextResponse.json({ success: true, free: true, enrollment_id: enrollmentId })
  if (amount < 10000) return NextResponse.json({ error: "Nominal pembayaran tidak valid" }, { status: 400 })

  try {
    const invoice = `STD-${(enrollmentId as string).slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
    const { error: pe } = await admin.from("payment_records").insert({
      user_id: user.id, venue_id: venueId, reference_type: "enrollment", reference_id: enrollmentId,
      amount, status: "pending", doku_invoice_id: invoice,
    })
    if (pe) return NextResponse.json({ error: "Gagal membuat catatan pembayaran" }, { status: 500 })
    const result = await createDokuPayment({
      amount, invoiceNumber: invoice, itemName: `Akademi: ${program.name}`.slice(0, 100),
      customerName: user.name, customerEmail: user.email, callbackUrl: `${getAppPublicUrl()}/academy?bayar=${enrollmentId}`,
    })
    return NextResponse.json({ success: true, enrollment_id: enrollmentId, payment_url: result.payment_url, invoice, amount })
  } catch (e: any) {
    console.error("[academy/enroll]", e?.message)
    return NextResponse.json({ error: "Gagal membuat pembayaran" }, { status: 502 })
  }
}
