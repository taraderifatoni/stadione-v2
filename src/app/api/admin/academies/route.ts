import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requirePlatformAdmin } from "@/lib/require-platform-admin"

/** Daftar akademi untuk halaman Akademi admin. Service role setelah cek platform admin. */
export async function GET() {
  const auth = await requirePlatformAdmin()
  if ("response" in auth) return auth.response
  const { data, error } = await createAdminClient()
    .from("academies")
    .select("id, name, venues(name, slug), students:students(id)")
    .limit(200)
  if (error) return NextResponse.json({ error: "Gagal memuat akademi." }, { status: 500 })
  return NextResponse.json({ academies: data || [] })
}
