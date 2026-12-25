import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { allowRate } from "@/lib/merch/http"
import { verificationReason } from "@/lib/auth/verification"

export const runtime = "nodejs"

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin")
  if (!origin) return false
  try {
    const o = new URL(origin)
    return o.host === req.headers.get("host") || o.origin === (process.env.NEXT_PUBLIC_SITE_URL || "")
  } catch { return false }
}

/** Status verifikasi akun yang sedang masuk. */
export async function GET() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const reason = verificationReason(data.user)
  return NextResponse.json({ verified: reason !== null, reason })
}

/** Kirim ulang tautan verifikasi. Dibatasi 1 kali per menit dan 5 kali per jam untuk tiap akun. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan" }, { status: 403 })
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data.user
  if (!user?.email) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  if (verificationReason(user)) return NextResponse.json({ ok: true, verified: true })

  if (!(await allowRate(`verify-min:${user.id}`, 1, 60))) return NextResponse.json({ error: "Tunggu satu menit sebelum meminta tautan lagi." }, { status: 429 })
  if (!(await allowRate(`verify-hour:${user.id}`, 5, 3600))) return NextResponse.json({ error: "Terlalu sering meminta tautan. Coba lagi dalam satu jam." }, { status: 429 })

  const base = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin
  const emailRedirectTo = `${base}/auth/callback`
  const { error } = await supabase.auth.resend({ type: "signup", email: user.email, options: { emailRedirectTo } })
  if (error) return NextResponse.json({ error: "Tautan belum bisa dikirim. Coba lagi sebentar lagi." }, { status: 502 })
  return NextResponse.json({ ok: true, sent: true })
}
