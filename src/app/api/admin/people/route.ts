import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

export const runtime = "nodejs"

/** Nama pelanggan untuk daftar admin. Hanya platform admin. Membaca metadata akun, tanpa tabel baru. */
export async function GET(request: NextRequest) {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const ids = (request.nextUrl.searchParams.get("ids") || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    .slice(0, 200)
  const admin = createAdminClient()
  const names: Record<string, string> = {}
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const { data } = await admin.auth.admin.getUserById(id)
      const meta = (data?.user?.user_metadata || {}) as Record<string, unknown>
      const name = String(meta.full_name || meta.name || "").trim()
      names[id] = name || (data?.user?.email ? data.user.email.split("@")[0] : "Pelanggan")
    })
  )
  return NextResponse.json({ names })
}
