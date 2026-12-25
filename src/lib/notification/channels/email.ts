import type { NotificationPayload } from "@/types"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendMail } from "@/lib/mail/send"

export async function sendEmailNotification(payload: NotificationPayload) {
  if (typeof window !== "undefined") return // surat hanya dikirim dari server

  let email = ""
  try {
    // auth.users tidak terbuka lewat REST; pakai API admin Auth.
    const { data } = await createAdminClient().auth.admin.getUserById(payload.userId)
    email = data?.user?.email || ""
  } catch { return }
  if (!email) return

  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://stadione.pro").replace(/\/$/, "")
  await sendMail({ to: email, subject: payload.title, text: payload.link ? `${payload.body}\n\n${site}${payload.link}` : payload.body })
}
