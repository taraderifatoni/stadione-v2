import type { NotificationPayload } from "@/types"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendMail } from "@/lib/mail/send"
import { notificationEmail } from "@/lib/mail/templates"

export async function sendEmailNotification(payload: NotificationPayload) {
  if (typeof window !== "undefined") return // surat hanya dikirim dari server

  let email = ""
  try {
    // auth.users tidak terbuka lewat REST; pakai API admin Auth.
    const { data } = await createAdminClient().auth.admin.getUserById(payload.userId)
    email = data?.user?.email || ""
  } catch { return }
  if (!email) return

  const tpl = notificationEmail({ title: payload.title, body: payload.body, link: payload.link })
  await sendMail({ to: email, ...tpl })
}
