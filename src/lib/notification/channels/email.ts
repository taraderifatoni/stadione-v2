import type { NotificationPayload } from "@/types"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendMail } from "@/lib/mail/send"

export async function sendEmailNotification(payload: NotificationPayload) {
  if (typeof window !== "undefined") return // surat hanya dikirim dari server

  let email = ""
  try {
    // Alamat email ada di skema auth, bukan di tabel yang bisa dibaca lewat PostgREST.
    const { data } = await createAdminClient().auth.admin.getUserById(payload.userId)
    email = data.user?.email || ""
  } catch { return }
  if (!email) return

  await sendMail({ to: email, subject: payload.title, text: payload.body })
}
