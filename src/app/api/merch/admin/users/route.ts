import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, fail, json } from "@/lib/merch/http"
import { sessionContext } from "@/lib/merch/roles"

export const runtime = "nodejs"

const MAX_RESULTS = 20
const PER_PAGE = 200
const MAX_PAGES = 10

export async function GET(req: Request) {
  const ctx = await sessionContext()
  if (!ctx) return fail(401, "Masuk terlebih dahulu")
  if (!ctx.isAdmin) return fail(403, "Khusus admin Merch")
  if (!(await allowRate(`admin-users:${ctx.user.id}`, 60, 300))) {
    return fail(429, "Terlalu banyak pencarian pengguna")
  }

  const rawQuery = new URL(req.url).searchParams.get("q") || ""
  const q = rawQuery.trim().toLowerCase().slice(0, 100)

  const db = createAdminClient()
  const matches: Array<{ id: string; name: string; email: string }> = []

  for (let page = 1; page <= MAX_PAGES && matches.length < MAX_RESULTS; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PER_PAGE })
    if (error) return fail(500, "Gagal memuat daftar pengguna")
    const list = data?.users || []
    for (const u of list) {
      const meta = (u.user_metadata || {}) as Record<string, unknown>
      const name = String(meta.full_name || meta.name || "").trim()
      const email = String(u.email || "").trim()
      if (!email && !name) continue
      if (q && !name.toLowerCase().includes(q) && !email.toLowerCase().includes(q)) continue
      matches.push({ id: u.id, name, email })
      if (matches.length >= MAX_RESULTS) break
    }
    if (list.length < PER_PAGE) break
  }

  return json({ ok: true, users: matches })
}
