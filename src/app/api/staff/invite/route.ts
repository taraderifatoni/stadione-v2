import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { canManageVenue, getSessionUser } from "@/lib/require-platform-admin"

export async function POST(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { email, venueId, role } = await request.json().catch(() => ({}))
  if (!email || !venueId || !role) {
    return NextResponse.json({ error: "email, venueId, role required" }, { status: 400 })
  }
  if (!["manager", "staff", "coach"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 })
  }
  // Reject header injection into the sendmail message below.
  if (typeof email !== "string" || !/^[^\s@<>]+@[^\s@<>]+$/.test(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 })
  }
  if (!(await canManageVenue(user.id, venueId))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const invitedBy = user.id

  const supabase = createAdminClient()
  const { data: invite } = await supabase.from("staff_invites").insert({
    venue_id: venueId, email, role, invited_by: invitedBy,
  }).select("token").single()

  const token = invite?.token
  const inviteUrl = `https://stadione.pro/invite?token=${token}`

  // Send email via local Postfix sendmail
  const message = [
    `From: Stadione <info@stadione.pro>`,
    `To: ${email}`,
    `Subject: Undangan Staff Stadione`,
    `Content-Type: text/plain; charset=UTF-8`,
    ``,
    `Anda diundang sebagai ${role} di Stadione.`,
    ``,
    `Klik tautan ini untuk menerima undangan:`,
    inviteUrl,
    ``,
    `Salam,`,
    `Tim Stadione`,
  ].join("\n")

  try {
    const { spawn } = await import("child_process")
    const proc = spawn("sendmail", ["-t", "-oi", "-f", "info@stadione.pro"], { stdio: ["pipe", "ignore", "pipe"] })
    proc.stdin.write(message)
    proc.stdin.end()
  } catch {}

  return NextResponse.json({ success: true, token })
}
