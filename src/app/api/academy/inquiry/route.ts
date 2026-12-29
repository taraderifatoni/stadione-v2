import { getSessionUser } from "@/lib/require-platform-admin"
import { createAdminClient } from "@/lib/supabase/admin"
import { createConversation } from "@/lib/cs/service"
import { sameOrigin, json, fail } from "@/lib/merch/http"
import { ageGroupFromBirthDate, parseAgeRange, validateEnrollInput } from "@/lib/academy-enroll"
import { inquiryMessage } from "@/lib/academy-inquiry"

export const runtime = "nodejs"

/**
 * POST: "Chat admin untuk biaya". Untuk program yang biayanya ditentukan admin (menyesuaikan usia).
 * Mencatat minat dan membuka percakapan di kotak masuk CS yang sudah ada (JFM/admin platform dikabari lewat lonceng).
 * Tidak ada tagihan dan tidak ada pembayaran. Aturan usia dan wali dicek di server, sama seperti pendaftaran minat.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Permintaan ditolak")
  const user = await getSessionUser()
  if (!user) return fail(401, "Masuk terlebih dahulu")
  const body = await req.json().catch(() => null)
  if (typeof body?.programId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.programId)) return fail(400, "Program tidak valid")

  const db = createAdminClient()
  const { data: program } = await db.from("programs")
    .select("id, name, age_group, is_active, price_on_request, academies(venue_id, venues(status))").eq("id", body.programId).maybeSingle()
  const acad = (program as any)?.academies
  if (!program || !program.is_active || !acad?.venue_id || acad?.venues?.status !== "active") return fail(404, "Program tidak tersedia")
  if (!(program as any).price_on_request) return fail(400, "Program ini memakai pendaftaran biasa")

  const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)
  const range = parseAgeRange((program as any).age_group)
  const v = validateEnrollInput(body, today, range, { interest: true })
  if (!v.ok) return fail(400, v.error)
  const input = v.value

  // Batas wajar: 3 percakapan terbuka per pengguna per tempat.
  const { count } = await db.from("stadione_cs_conversations").select("id", { count: "exact", head: true })
    .eq("requester_id", user.id).eq("venue_id", acad.venue_id).eq("topic", "member").neq("status", "resolved")
  if ((count ?? 0) >= 3) return fail(429, "Kamu sudah punya beberapa chat yang menunggu jawaban admin")

  // Catat minat (terstruktur untuk daftar admin); duplikat diabaikan.
  const { error: ie } = await db.from("academy_interests").insert({
    program_id: program.id, parent_user_id: user.id, child_name: input.childName, birth_date: input.birthDate,
    gender: input.gender, relationship: input.relationship, filler: input.filler,
    contact_phone: input.contactWhatsapp ?? null, guardian_name: input.guardianName ?? null,
  })
  if (ie && ie.code !== "23505") return fail(500, "Gagal menyimpan data")

  const rangeText = range.max === null ? `usia ${range.min} tahun ke atas` : `usia ${range.min}-${range.max} tahun`
  const r = await createConversation(user.id, {
    topic: "member", venueId: acad.venue_id, subject: `Tanya biaya ${program.name}`,
    message: inquiryMessage(program.name, rangeText, ageGroupFromBirthDate(input.birthDate, today, range), input),
  })
  if ("error" in r) return fail(400, r.error ?? "Gagal membuka chat")
  return json({ ok: true, conversationId: r.conversation.id })
}
