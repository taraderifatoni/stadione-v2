import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { adminEmails } from "@/lib/merch/roles"
import { REF_STATUS_LABEL, fmtClock, fmtDay } from "../topics"
import { buildGuideContext, type ChatCounts, type GuideContext, type GuideDb, type Grants } from "./context"

const jakartaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()) // YYYY-MM-DD
const jakartaClock = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date())

/** Hak akses dibaca dari database berdasarkan pengguna yang masuk; tidak pernah dari klien. */
export async function loadGrants(userId: string | null, email: string | null | undefined): Promise<Grants> {
  const empty: Grants = { userId: null, platformAdmin: false, merchAdmin: false, ownerVenueIds: [], managerVenueIds: [], staffVenueIds: [], coachVenueIds: [], vendorIds: [], vendorOwnerIds: [] }
  if (!userId) return empty
  const db = createAdminClient()
  const [{ data: vr }, { data: mr }, { data: own }] = await Promise.all([
    db.from("venue_roles").select("role, venue_id").eq("user_id", userId),
    db.from("merch_roles").select("role, vendor_id").eq("user_id", userId),
    db.from("merch_vendors").select("id").eq("owner_id", userId),
  ])
  const v = vr ?? [], m = mr ?? []
  const ids = (rows: { role: string; venue_id: string | null }[], role: string) => rows.filter((r) => r.role === role && r.venue_id).map((r) => r.venue_id as string)
  const ownedVendors = (own ?? []).map((x) => x.id as string)
  return {
    userId,
    platformAdmin: v.some((r) => r.role === "platform_admin"),
    merchAdmin: m.some((r) => r.role === "admin") || (!!email && adminEmails().includes(email.toLowerCase())),
    ownerVenueIds: ids(v, "owner"), managerVenueIds: ids(v, "manager"), staffVenueIds: ids(v, "staff"), coachVenueIds: ids(v, "coach"),
    vendorIds: [...new Set([...m.filter((r) => ["vendor_owner", "vendor_operator"].includes(r.role) && r.vendor_id).map((r) => r.vendor_id as string), ...ownedVendors])],
    vendorOwnerIds: [...new Set([...m.filter((r) => r.role === "vendor_owner" && r.vendor_id).map((r) => r.vendor_id as string), ...ownedVendors])],
  }
}

async function chatCounts(col: "venue_id" | "vendor_id", ids: string[]): Promise<ChatCounts> {
  const { data } = await createAdminClient().from("stadione_cs_conversations").select("first_responded_at, first_response_due_at").in(col, ids).neq("status", "resolved")
  const rows = data ?? [], now = Date.now()
  return { open: rows.length, overdue: rows.filter((r) => !r.first_responded_at && new Date(r.first_response_due_at).getTime() < now).length }
}

export const realGuideDb: GuideDb = {
  async bookingsOf(userId) {
    const { data } = await createAdminClient().from("bookings").select("id, booking_date, start_time, status, venues(name)").eq("user_id", userId).order("created_at", { ascending: false }).limit(10)
    return (data ?? []).map((x) => ({ id: x.id, label: `${(x.venues as unknown as { name?: string } | null)?.name ?? "Venue"}, ${fmtDay(String(x.booking_date))} ${fmtClock(String(x.start_time))}`, status: x.status }))
  },
  async ordersOf(userId) {
    const { data } = await createAdminClient().from("merch_orders").select("id, invoice, state").eq("buyer_id", userId).neq("state", "quoted").order("created_at", { ascending: false }).limit(10)
    return (data ?? []).map((x) => ({ id: x.id, label: `Jersey ${(x.invoice ?? "").slice(-6)}`, status: x.state }))
  },
  async childCount(userId) {
    const { count } = await createAdminClient().from("student_parents").select("student_id", { count: "exact", head: true }).eq("parent_user_id", userId)
    return count ?? 0
  },
  async venueToday(venueIds) {
    const db = createAdminClient()
    const [{ data: venues }, { data: rows }] = await Promise.all([
      db.from("venues").select("id, name, slug").in("id", venueIds),
      db.from("bookings").select("venue_id, status, start_time").in("venue_id", venueIds).eq("booking_date", jakartaToday()).in("status", ["pending", "paid", "confirmed", "ongoing"]),
    ])
    const now = jakartaClock()
    return (venues ?? []).map((v) => {
      const mine = (rows ?? []).filter((r) => r.venue_id === v.id)
      const upcoming = mine.filter((r) => r.status !== "pending" && String(r.start_time).slice(0, 5) >= now).map((r) => String(r.start_time).slice(0, 5)).sort()
      return { venueId: v.id, name: v.name, slug: v.slug, total: mine.length, pending: mine.filter((r) => r.status === "pending").length, next: upcoming[0] ?? null }
    })
  },
  venueChats: (ids) => chatCounts("venue_id", ids),
  vendorChats: (ids) => chatCounts("vendor_id", ids),
  async venuePayoutSet(ids) {
    const { count } = await createAdminClient().from("partner_payout_accounts").select("id", { count: "exact", head: true }).eq("kind", "venue").in("ref_id", ids)
    return count ?? 0
  },
  async vendorPayoutSet(ids) {
    const { count } = await createAdminClient().from("partner_payout_accounts").select("id", { count: "exact", head: true }).eq("kind", "vendor").in("ref_id", ids)
    return count ?? 0
  },
  async vendorStates(ids) {
    const { data } = await createAdminClient().from("merch_fulfillments").select("production_state").in("vendor_id", ids).neq("production_state", "delivered")
    const m = new Map<string, number>()
    for (const r of data ?? []) m.set(r.production_state, (m.get(r.production_state) ?? 0) + 1)
    return [...m].map(([state, count]) => ({ state, count }))
  },
  async venueInfo(ids) {
    const { data } = await createAdminClient().from("venues").select("name, slug").in("id", ids)
    return data ?? []
  },
  async adminCounts({ platform, merch }) {
    const db = createAdminClient()
    const [apps, issues] = platform ? await Promise.all([
      db.from("venue_applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
      db.from("payment_issues").select("id", { count: "exact", head: true }).is("resolved_at", null),
    ]) : [{ count: 0 }, { count: 0 }]
    let q = db.from("stadione_cs_conversations").select("first_responded_at, first_response_due_at").neq("status", "resolved")
    if (!platform && merch) q = q.eq("scope", "merch")
    const { data } = await q
    const rows = data ?? [], now = Date.now()
    return { pendingApplications: apps.count ?? 0, paymentIssues: issues.count ?? 0,
      chats: { open: rows.length, overdue: rows.filter((r) => !r.first_responded_at && new Date(r.first_response_due_at).getTime() < now).length } }
  },
}

export async function loadGuideContext(userId: string | null, email: string | null | undefined): Promise<GuideContext | null> {
  return buildGuideContext(await loadGrants(userId, email), realGuideDb)
}
export { REF_STATUS_LABEL }
