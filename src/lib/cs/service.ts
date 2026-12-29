import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { adminEmails } from "@/lib/merch/roles"
import { sendNotification } from "@/lib/notification/notify"
import { topicById, firstResponseDue, REF_STATUS_LABEL, fmtDay, fmtClock, type CsRefType } from "./topics"

export type { CsConversation, CsActor } from "./access"
export { canAccess, isStaffActor } from "./access"
import { canAccess, staffLink, type CsActor, type CsConversation } from "./access"

export async function csActor(userId: string, email: string | null | undefined): Promise<CsActor> {
  const db = createAdminClient()
  const [{ data: vr }, { data: mr }] = await Promise.all([
    db.from("venue_roles").select("role, venue_id").eq("user_id", userId),
    db.from("merch_roles").select("role, vendor_id").eq("user_id", userId),
  ])
  const venueRows = vr ?? []
  const merchRows = mr ?? []
  return {
    userId,
    platformAdmin: venueRows.some((r) => r.role === "platform_admin"),
    merchAdmin: merchRows.some((r) => r.role === "admin") || (!!email && adminEmails().includes(email.toLowerCase())),
    venueIds: venueRows.filter((r) => r.venue_id && ["owner", "manager", "staff"].includes(r.role)).map((r) => r.venue_id as string),
    vendorIds: merchRows.filter((r) => r.vendor_id && ["vendor_owner", "vendor_operator"].includes(r.role)).map((r) => r.vendor_id as string),
  }
}

/**
 * Klien untuk MEMBACA percakapan. Pengguna biasa dan mitra memakai sesi mereka sendiri, jadi batas akses
 * ditegakkan database (RLS), bukan hanya kode. Admin platform dan admin Merch lewat email memakai klien server.
 */
export async function readerDb(a: CsActor) {
  return a.platformAdmin || a.merchAdmin ? createAdminClient() : await createClient()
}

/** Pelanggan boleh mengaitkan hanya pesanan miliknya sendiri. Mengembalikan tujuan (venue/vendor) dari pesanan itu. */
export async function resolveRef(userId: string, type: CsRefType, id: string): Promise<{ venue_id: string | null; vendor_id: string | null; label: string } | null> {
  const db = createAdminClient()
  if (type === "booking") {
    const { data } = await db.from("bookings").select("id, user_id, venue_id, booking_date, venues(name)").eq("id", id).maybeSingle()
    if (!data || data.user_id !== userId) return null
    const v = data.venues as unknown as { name?: string } | null
    return { venue_id: data.venue_id, vendor_id: null, label: `Booking ${v?.name ?? ""} ${data.booking_date}`.trim() }
  }
  const { data: o } = await db.from("merch_orders").select("id, buyer_id, invoice, snapshot").eq("id", id).maybeSingle()
  if (!o || o.buyer_id !== userId) return null
  const snap = (o.snapshot ?? {}) as { vendor_id?: string; vendor?: { service_id?: string } | string }
  let vendorId: string | null = (await db.from("merch_payouts").select("vendor_id").eq("order_id", o.id).maybeSingle()).data?.vendor_id ?? null
  if (!vendorId && typeof snap.vendor_id === "string") vendorId = snap.vendor_id
  if (!vendorId && typeof snap.vendor === "object" && snap.vendor?.service_id) {
    vendorId = (await db.from("merch_vendor_services").select("vendor_id").eq("id", snap.vendor.service_id).maybeSingle()).data?.vendor_id ?? null
  }
  return { venue_id: null, vendor_id: vendorId, label: `Pesanan jersey ${(o.invoice ?? "").slice(-6)}`.trim() }
}

export async function createConversation(userId: string, input: { topic: string; refId?: string | null; message: string; venueId?: string; subject?: string }) {
  const topic = topicById(input.topic)
  if (!topic) return { error: "Topik tidak dikenal" as const }
  let venue_id: string | null = null, vendor_id: string | null = null, label = topic.label
  if (topic.ref && input.refId) {
    const r = await resolveRef(userId, topic.ref, input.refId)
    if (!r) return { error: "Pesanan tidak ditemukan" as const }
    venue_id = r.venue_id; vendor_id = r.vendor_id; label = `${topic.label} · ${r.label}`
  } else if (topic.ref && topic.problem) {
    return { error: "Pilih pesanan yang dimaksud supaya kami bisa langsung memeriksa" as const }
  }
  // venueId/subject hanya diisi server (bukan dari klien): untuk permintaan yang terkait satu tempat tanpa pesanan.
  if (input.venueId && !venue_id) venue_id = input.venueId
  if (input.subject) label = input.subject
  const db = createAdminClient()
  const now = new Date()
  const { data: conv, error } = await db.from("stadione_cs_conversations").insert({
    requester_id: userId, scope: topic.scope, topic: topic.id,
    ref_type: input.refId && topic.ref ? topic.ref : null, ref_id: input.refId && topic.ref ? input.refId : null,
    venue_id, vendor_id, subject: label.slice(0, 140), is_problem: topic.problem,
    first_response_due_at: firstResponseDue(topic, now).toISOString(),
  }).select("*").single()
  if (error || !conv) {
    // Sudah ada percakapan terbuka untuk pesanan + topik ini: lanjutkan di sana.
    if (error?.code === "23505" && input.refId && topic.ref) {
      const { data: ex } = await db.from("stadione_cs_conversations").select("*").eq("requester_id", userId)
        .eq("ref_id", input.refId).eq("topic", topic.id).neq("status", "resolved").maybeSingle()
      if (ex) { await addMessage(ex as CsConversation, userId, "customer", input.message); return { conversation: ex as CsConversation, existing: true as const } }
    }
    return { error: "Gagal membuat percakapan" as const }
  }
  await db.from("stadione_cs_messages").insert({ conversation_id: conv.id, sender_id: userId, sender_role: "customer", body: input.message })
  await notifyStaff(conv as CsConversation)
  return { conversation: conv as CsConversation, existing: false as const }
}

export async function addMessage(conv: CsConversation, senderId: string, role: "customer" | "staff", body: string) {
  const db = createAdminClient()
  await db.from("stadione_cs_messages").insert({ conversation_id: conv.id, sender_id: senderId, sender_role: role, body })
  const patch: Record<string, unknown> = { last_message_at: new Date().toISOString(), last_sender_role: role }
  if (role === "staff") {
    patch.status = "waiting_customer"; patch.resolved_at = null
    if (!conv.first_responded_at) patch.first_responded_at = new Date().toISOString()
    if (!conv.assigned_to) patch.assigned_to = senderId
  } else {
    patch.status = "open"; patch.resolved_at = null
  }
  await db.from("stadione_cs_conversations").update(patch).eq("id", conv.id)
  if (role === "staff") {
    await sendNotification({ userId: conv.requester_id, type: "cs.reply", title: "Tim Stadione membalas", body: `Ada balasan untuk "${conv.subject}". Buka untuk membaca dan membalas.`, channels: ["in_app", "push", "email"], link: `/bantuan/${conv.id}`, metadata: { conversation_id: conv.id } }).catch(() => {})
  } else if (conv.status === "resolved") {
    await notifyStaff(conv)
  }
}

/** Beri tahu pihak yang berwenang lewat notifikasi dalam aplikasi, dengan tautan ke tempat kerja masing-masing. */
async function notifyStaff(conv: CsConversation) {
  const db = createAdminClient()
  const targets = new Map<string, string>() // userId -> tautan
  if (conv.scope === "venue" && conv.venue_id) {
    const slug = (await db.from("venues").select("slug").eq("id", conv.venue_id).maybeSingle()).data?.slug
    const { data } = await db.from("venue_roles").select("user_id").eq("venue_id", conv.venue_id).in("role", ["owner", "manager"])
    data?.forEach((r) => targets.set(r.user_id, staffLink("venue", conv.id, slug)))
  }
  if (conv.scope === "merch" && conv.vendor_id) {
    const { data } = await db.from("merch_roles").select("user_id").eq("vendor_id", conv.vendor_id).in("role", ["vendor_owner", "vendor_operator"])
    data?.forEach((r) => targets.set(r.user_id, staffLink("vendor", conv.id)))
  }
  // Permintaan kunjungan pertama: admin platform tetap dikabari sebagai cadangan bila tempatnya belum menanggapi.
  if (!targets.size || conv.subject.startsWith("Kunjungan pertama")) {
    const { data } = await db.from("venue_roles").select("user_id").eq("role", "platform_admin")
    data?.forEach((r) => { if (!targets.has(r.user_id)) targets.set(r.user_id, staffLink("admin", conv.id)) }) // akun yang juga manajer venue tetap memakai tautan kotak masuk venue
  }
  await Promise.all([...targets].map(([userId, link]) => sendNotification({
    userId, type: "cs.new", title: conv.is_problem ? "Kendala pelanggan baru" : "Pertanyaan pelanggan baru",
    body: conv.subject, link, metadata: { conversation_id: conv.id },
  }).catch(() => {})))
}

/** Daftar percakapan yang boleh dilihat aktor ini (admin/mitra). Pelanggan memakai listMine. */
export async function listForStaff(a: CsActor, f: { scope?: string; problem?: boolean; status?: string; venueId?: string }) {
  const db = await readerDb(a)
  let q = db.from("stadione_cs_conversations").select("*").order("last_message_at", { ascending: false }).limit(200)
  if (f.scope) q = q.eq("scope", f.scope)
  if (f.problem) q = q.eq("is_problem", true)
  if (f.venueId) q = q.eq("venue_id", f.venueId)
  if (f.status === "aktif") q = q.neq("status", "resolved")
  else if (f.status) q = q.eq("status", f.status)
  const { data } = await q
  const rows = ((data ?? []) as CsConversation[]).filter((c) => c.requester_id !== a.userId && canAccess(a, c) === "staff")
  const names = await requesterNames(rows.map((r) => r.requester_id))
  const now = Date.now()
  // Urutan: lewat target dulu, lalu menunggu kami (target terdekat), lalu menunggu pelanggan, terakhir selesai.
  const rank = (c: CsConversation) => c.status === "resolved" ? 3 : c.status === "waiting_customer" ? 2
    : !c.first_responded_at && new Date(c.first_response_due_at).getTime() < now ? 0 : 1
  return rows.map((c) => ({ ...c, requester_name: names.get(c.requester_id) ?? "Pelanggan" }))
    .sort((x, y) => rank(x) - rank(y) || (rank(x) <= 1 ? +new Date(x.first_response_due_at) - +new Date(y.first_response_due_at) : +new Date(y.last_message_at) - +new Date(x.last_message_at)))
}

/** Nama depan saja untuk tim; pelanggan tanpa nama tersimpan disebut "Pelanggan". */
export async function requesterNames(ids: string[]) {
  const out = new Map<string, string>()
  if (!ids.length) return out
  const { data } = await createAdminClient().from("user_profiles").select("user_id, full_name").in("user_id", [...new Set(ids)])
  for (const r of data ?? []) { const f = String(r.full_name ?? "").trim().split(/\s+/)[0]; if (f) out.set(r.user_id, f) }
  return out
}

export async function listMine(userId: string) {
  const { data } = await (await createClient()).from("stadione_cs_conversations").select("*")
    .eq("requester_id", userId).order("last_message_at", { ascending: false }).limit(50)
  return (data ?? []) as CsConversation[]
}

export async function getConversation(id: string, a: CsActor) {
  const { data } = await (await readerDb(a)).from("stadione_cs_conversations").select("*").eq("id", id).maybeSingle()
  return (data as CsConversation | null) ?? null
}

/** Ringkasan booking/pesanan yang dibicarakan, untuk panel samping tim. Tanpa nama atau kontak pelanggan. */
export async function refContext(c: CsConversation): Promise<{ title: string; rows: [string, string][] } | null> {
  if (!c.ref_id) return null
  const db = createAdminClient()
  const rp = (n: number) => `Rp ${Number(n).toLocaleString("id-ID")}`
  if (c.ref_type === "booking") {
    const { data: b } = await db.from("bookings").select("booking_date, start_time, end_time, status, final_price, venues(name)").eq("id", c.ref_id).maybeSingle()
    if (!b) return null
    return { title: "Booking", rows: [
      ["Venue", (b.venues as unknown as { name?: string } | null)?.name ?? "-"], ["Tanggal", fmtDay(String(b.booking_date))],
      ["Jam", `${fmtClock(String(b.start_time))}-${fmtClock(String(b.end_time))}`], ["Status", REF_STATUS_LABEL[String(b.status)] ?? String(b.status)], ["Total", rp(b.final_price)],
    ] }
  }
  const { data: o } = await db.from("merch_orders").select("invoice, state, total_idr, created_at").eq("id", c.ref_id).maybeSingle()
  if (!o) return null
  const vendor = c.vendor_id ? (await db.from("merch_vendors").select("name").eq("id", c.vendor_id).maybeSingle()).data?.name : null
  return { title: "Pesanan jersey", rows: [
    ["Nomor", `…${String(o.invoice ?? "").slice(-6)}`], ["Status", REF_STATUS_LABEL[String(o.state)] ?? String(o.state)], ["Total", rp(o.total_idr)],
    ["Dipesan", new Date(o.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" })], ["Mitra produksi", vendor ?? "belum ditentukan"],
  ] }
}
