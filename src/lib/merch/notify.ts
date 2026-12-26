import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"

export type MerchNotice =
  | "merch.order_new" | "merch.order_decided" | "merch.nego_offer" | "merch.nego_answer" | "merch.delay_notice"
  | "merch.cs_needed" | "merch.cs_choice" | "merch.chat" | "merch.mediation_open" | "merch.mediation_ready" | "merch.reprint"

/** Pengguna mitra: pemilik dan operator. */
export async function vendorUserIds(vendorId: string): Promise<string[]> {
  const db = createAdminClient()
  const ids = new Set<string>()
  const { data: v } = await db.from("merch_vendors").select("owner_id").eq("id", vendorId).maybeSingle()
  if (v?.owner_id) ids.add(v.owner_id)
  const { data: roles } = await db.from("merch_roles").select("user_id").eq("vendor_id", vendorId).in("role", ["vendor_owner", "vendor_operator"])
  for (const r of roles || []) ids.add(r.user_id)
  return [...ids]
}
export async function adminUserIds(): Promise<string[]> {
  const db = createAdminClient()
  const { data } = await db.from("merch_roles").select("user_id").eq("role", "admin")
  const ids = new Set((data || []).map(r => r.user_id as string))
  // Admin utama datang dari daftar email di pengaturan server, bukan dari tabel peran.
  const emails = (process.env.MERCH_ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean)
  if (emails.length) {
    try {
      const { data: users } = await db.auth.admin.listUsers({ page: 1, perPage: 200 })
      for (const u of users?.users || []) if (u.email && emails.includes(u.email.toLowerCase())) ids.add(u.id)
    } catch { /* lonceng admin tidak boleh menggagalkan alur */ }
  }
  return [...ids]
}
export async function orderParties(orderId: string): Promise<{ buyer: string | null; vendor: string | null }> {
  const db = createAdminClient()
  const { data: o } = await db.from("merch_orders").select("buyer_id").eq("id", orderId).maybeSingle()
  const { data: f } = await db.from("merch_fulfillments").select("vendor_id").eq("order_id", orderId).maybeSingle()
  return { buyer: o?.buyer_id ?? null, vendor: f?.vendor_id ?? null }
}

/** Lonceng dalam aplikasi untuk langkah yang butuh tindakan seseorang. Tidak pernah menggagalkan alur utama. */
export async function notifyMerch(userIds: string[], type: MerchNotice, title: string, body: string, link: string, key?: string) {
  try {
    let ids = [...new Set(userIds.filter(Boolean))]
    const db = createAdminClient()
    if (key && ids.length) {
      // Callback pembayaran dan klik ganda bisa mengulang; satu kunci = satu lonceng per orang.
      const { data: seen } = await db.from("notifications").select("user_id").eq("type", type).in("user_id", ids).contains("metadata", { key })
      const had = new Set((seen || []).map(r => r.user_id as string))
      ids = ids.filter(i => !had.has(i))
    }
    if (!ids.length) return
    await db.from("notifications").insert(ids.map(user_id => ({
      user_id, type, title, body, link, channels_used: ["in_app"], metadata: key ? { key } : {},
    })))
  } catch { /* lonceng gagal tidak boleh menghentikan pesanan */ }
}
