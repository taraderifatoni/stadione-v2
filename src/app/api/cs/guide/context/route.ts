import { NextResponse } from "next/server"
import { getSessionUser } from "@/lib/require-platform-admin"
import { loadGuideContext } from "@/lib/cs/guide/data"

export const runtime = "nodejs"

/** Data pemandu untuk pengguna yang masuk, sudah dibatasi menurut peran di server. Tanpa login: tanpa data. */
export async function GET() {
  const user = await getSessionUser()
  const ctx = await loadGuideContext(user?.id ?? null, user?.email)
  return NextResponse.json({ signedIn: !!user, context: ctx }, { headers: { "Cache-Control": "no-store" } })
}
