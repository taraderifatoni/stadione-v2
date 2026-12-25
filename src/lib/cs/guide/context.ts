/**
 * Data untuk pemandu, dibatasi menurut peran DI SERVER. Pembatasan terjadi di sini (id yang boleh dibaca berasal dari
 * hak akses pengguna, bukan dari teks pertanyaan) dan bukan dengan menyembunyikan di layar. Modul ini tidak menyentuh
 * database sendiri: semua baca lewat `GuideDb`, supaya bisa diuji dengan data palsu.
 */
export interface GuideRef { id: string; label: string; status: string }
export interface VenueToday { venueId: string; name: string; slug: string; total: number; pending: number; next: string | null }
export interface VendorState { state: string; count: number }
export interface ChatCounts { open: number; overdue: number }

export interface GuideDb {
  bookingsOf(userId: string): Promise<GuideRef[]>
  ordersOf(userId: string): Promise<GuideRef[]>
  childCount(userId: string): Promise<number>
  venueToday(venueIds: string[]): Promise<VenueToday[]>
  venueChats(venueIds: string[]): Promise<ChatCounts>
  venuePayoutSet(venueIds: string[]): Promise<number>      // jumlah venue yang sudah punya rekening
  vendorStates(vendorIds: string[]): Promise<VendorState[]>
  vendorChats(vendorIds: string[]): Promise<ChatCounts>
  vendorPayoutSet(vendorIds: string[]): Promise<number>
  venueInfo(venueIds: string[]): Promise<{ name: string; slug: string }[]>
  adminCounts(opts: { platform: boolean; merch: boolean }): Promise<{ pendingApplications: number; paymentIssues: number; chats: ChatCounts }>
}

/** Hak akses pengguna yang sedang masuk, dibaca dari database (bukan dari klien). */
export interface Grants {
  userId: string | null
  platformAdmin: boolean
  merchAdmin: boolean
  ownerVenueIds: string[]
  managerVenueIds: string[]
  staffVenueIds: string[]
  coachVenueIds: string[]
  vendorIds: string[]
  vendorOwnerIds: string[]
}

export type GuideRole = "customer" | "venue_owner" | "venue_manager" | "venue_staff" | "coach" | "vendor" | "parent" | "admin"

export interface GuideContext {
  bookings: GuideRef[]
  orders: GuideRef[]
  roles?: GuideRole[]
  venue?: { today: (Omit<VenueToday, "pending"> & { pending?: number })[]; chats: ChatCounts; payoutSetCount?: number; ownerCount: number }
  vendor?: { toFinish: VendorState[]; shipped: number; chats: ChatCounts; payoutSet?: boolean }
  coach?: { venues: { name: string; slug: string }[] }
  parent?: { children: number }
  admin?: { pendingApplications?: number; paymentIssues?: number; chats: ChatCounts }
}

const uniq = (a: string[]) => [...new Set(a)]
export const TO_FINISH = ["accepted", "in_production", "qc", "qc_failed"]

export async function buildGuideContext(g: Grants, db: GuideDb): Promise<GuideContext | null> {
  if (!g.userId) return null // pengunjung: tanpa data apa pun
  const ctx: GuideContext = { bookings: [], orders: [], roles: ["customer"] }
  const [bookings, orders, children] = await Promise.all([db.bookingsOf(g.userId), db.ordersOf(g.userId), db.childCount(g.userId)])
  ctx.bookings = bookings; ctx.orders = orders
  if (children > 0) { ctx.parent = { children }; ctx.roles!.push("parent") }

  const owner = uniq(g.ownerVenueIds), manager = uniq([...g.ownerVenueIds, ...g.managerVenueIds])
  const venueIds = uniq([...manager, ...g.staffVenueIds])
  if (venueIds.length) {
    const [today, chats] = await Promise.all([db.venueToday(venueIds), db.venueChats(venueIds)])
    ctx.venue = {
      // Hanya manajer/pemilik yang melihat jumlah yang menunggu pembayaran; staf hanya jadwal.
      today: today.filter((t) => venueIds.includes(t.venueId)).map((t) => manager.includes(t.venueId) ? t : { venueId: t.venueId, name: t.name, slug: t.slug, total: t.total, next: t.next }),
      chats, ownerCount: owner.length,
    }
    if (owner.length) ctx.venue.payoutSetCount = await db.venuePayoutSet(owner)
    if (g.ownerVenueIds.length) ctx.roles!.push("venue_owner")
    else if (g.managerVenueIds.length) ctx.roles!.push("venue_manager")
    if (g.staffVenueIds.length) ctx.roles!.push("venue_staff")
  }
  const coachOnly = uniq(g.coachVenueIds)
  if (coachOnly.length) { ctx.coach = { venues: await db.venueInfo(coachOnly) }; ctx.roles!.push("coach") }

  const vendorIds = uniq(g.vendorIds)
  if (vendorIds.length) {
    const [states, chats] = await Promise.all([db.vendorStates(vendorIds), db.vendorChats(vendorIds)])
    ctx.vendor = { toFinish: states.filter((s) => TO_FINISH.includes(s.state)), shipped: states.find((s) => s.state === "shipped")?.count ?? 0, chats }
    const vo = uniq(g.vendorOwnerIds).filter((id) => vendorIds.includes(id))
    if (vo.length) ctx.vendor.payoutSet = (await db.vendorPayoutSet(vo)) >= vo.length
    ctx.roles!.push("vendor")
  }
  if (g.platformAdmin || g.merchAdmin) {
    // Admin Merch tidak mendapat angka venue, dan sebaliknya diatur oleh opsi yang dikirim.
    const a = await db.adminCounts({ platform: g.platformAdmin, merch: g.merchAdmin })
    ctx.admin = { chats: a.chats, ...(g.platformAdmin ? { pendingApplications: a.pendingApplications, paymentIssues: a.paymentIssues } : {}) }
    ctx.roles!.push("admin")
  }
  return ctx
}
