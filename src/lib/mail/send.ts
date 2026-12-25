/**
 * Satu pintu untuk email yang dikirim aplikasi (undangan staf, notifikasi, balasan CS).
 *
 * Surat dikirim lewat Postfix di server (`sendmail`) dengan pengirim `noreply@stadione.pro`.
 * Tanda tangan DKIM stadione.pro dipasang oleh Postfix (OpenDKIM), bukan oleh kode ini.
 * Email verifikasi akun dan reset kata sandi TIDAK lewat sini: itu dikirim auth server (GOTRUE_SMTP_*).
 */
export interface MailInput { to: string; subject: string; text: string; replyTo?: string }
export interface MailResult { ok: boolean; error?: string }

const ADDRESS = /^[^\s@<>"',;]+@[^\s@<>"',;]+$/
const noBreaks = (s: string) => !/[\r\n]/.test(s)

export function validateMail(m: MailInput): string | null {
  if (!ADDRESS.test(m.to)) return "Alamat penerima tidak valid"
  if (m.replyTo && !ADDRESS.test(m.replyTo)) return "Alamat balasan tidak valid"
  if (!noBreaks(m.subject) || m.subject.length > 200) return "Judul tidak valid"
  if (!m.text.trim()) return "Isi kosong"
  return null
}

const fromName = "Stadione"
const fromAddress = () => {
  const a = process.env.MAIL_FROM_ADDRESS || "noreply@stadione.pro"
  return ADDRESS.test(a) ? a : "noreply@stadione.pro"
}

/** Judul dikodekan RFC 2047 supaya huruf non-ASCII tidak rusak. */
const encodeSubject = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`)

export async function sendMail(m: MailInput): Promise<MailResult> {
  const bad = validateMail(m)
  if (bad) return { ok: false, error: bad }
  try {
    const { spawn } = await import("child_process")
    const message = [
      `From: ${fromName} <${fromAddress()}>`, `To: ${m.to}`, ...(m.replyTo ? [`Reply-To: ${m.replyTo}`] : []),
      `Subject: ${encodeSubject(m.subject)}`, `MIME-Version: 1.0`, `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: 8bit`, ``, m.text,
    ].join("\n")
    await new Promise<void>((resolve, reject) => {
      const proc = spawn("sendmail", ["-t", "-oi", "-f", fromAddress()], { stdio: ["pipe", "ignore", "pipe"] })
      proc.stdin.write(message); proc.stdin.end()
      proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`sendmail ${code}`))))
      proc.on("error", reject)
    })
    return { ok: true }
  } catch {
    return { ok: false, error: "sendmail gagal" }
  }
}
