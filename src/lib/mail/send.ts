/**
 * Satu pintu untuk email yang dikirim aplikasi (undangan staf, notifikasi, balasan CS).
 *
 * Bila `RESEND_API_KEY` terisi, surat dikirim lewat Resend (domain stadione.pro dengan SPF dan DKIM sendiri).
 * Bila tidak, jatuh ke `sendmail` lokal seperti sebelumnya, supaya tidak ada yang rusak sebelum Resend aktif.
 * Email verifikasi akun dan reset kata sandi TIDAK lewat sini: itu dikirim auth server (GOTRUE_SMTP_*).
 */
export interface MailInput { to: string; subject: string; text: string; html?: string; replyTo?: string }
export interface MailResult { ok: boolean; provider: "resend" | "sendmail" | "none"; error?: string }

const ADDRESS = /^[^\s@<>"',;]+@[^\s@<>"',;]+$/
const noBreaks = (s: string) => !/[\r\n]/.test(s)

export function validateMail(m: MailInput): string | null {
  if (!ADDRESS.test(m.to)) return "Alamat penerima tidak valid"
  if (m.replyTo && !ADDRESS.test(m.replyTo)) return "Alamat balasan tidak valid"
  if (!noBreaks(m.subject) || m.subject.length > 200) return "Judul tidak valid"
  if (!m.text.trim()) return "Isi kosong"
  return null
}

function fromAddress() {
  const f = process.env.MAIL_FROM || "Stadione <noreply@stadione.pro>"
  return noBreaks(f) ? f : "Stadione <noreply@stadione.pro>"
}

export async function sendMail(m: MailInput): Promise<MailResult> {
  const bad = validateMail(m)
  if (bad) return { ok: false, provider: "none", error: bad }
  const key = process.env.RESEND_API_KEY
  if (key) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: fromAddress(), to: [m.to], subject: m.subject, text: m.text, html: m.html, reply_to: m.replyTo }),
      })
      if (!res.ok) return { ok: false, provider: "resend", error: `Resend ${res.status}` }
      return { ok: true, provider: "resend" }
    } catch {
      return { ok: false, provider: "resend", error: "Resend tidak terjangkau" }
    }
  }
  try {
    const { spawn } = await import("child_process")
    const message = [
      `From: ${fromAddress()}`, `To: ${m.to}`, ...(m.replyTo ? [`Reply-To: ${m.replyTo}`] : []),
      `Subject: ${m.subject}`, `Content-Type: text/plain; charset=UTF-8`, ``, m.text,
    ].join("\n")
    await new Promise<void>((resolve, reject) => {
      const proc = spawn("sendmail", ["-t", "-oi", "-f", "info@stadione.pro"], { stdio: ["pipe", "ignore", "pipe"] })
      proc.stdin.write(message); proc.stdin.end()
      proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`sendmail ${code}`))))
      proc.on("error", reject)
    })
    return { ok: true, provider: "sendmail" }
  } catch {
    return { ok: false, provider: "sendmail", error: "sendmail gagal" }
  }
}
