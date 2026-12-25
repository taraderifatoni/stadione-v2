/**
 * Satu tata letak untuk semua email Stadione (email akun dari auth server dan email dari aplikasi).
 *
 * Aturan: satu pesan, satu tombol, banyak ruang kosong. Tabel + gaya sebaris supaya aman di Gmail,
 * Outlook, dan aplikasi surat HP. Tanpa gambar latar, tanpa JavaScript.
 *
 * File ini sengaja tidak mengimpor apa pun supaya bisa dijalankan juga oleh skrip build
 * (`scripts/email/build-auth-templates.mjs`) yang membuat templat untuk auth server.
 */

export interface EmailButton { label: string; url: string }
export interface EmailFact { label: string; value: string }
export interface EmailContent {
  /** Kalimat pratinjau di daftar kotak masuk (disembunyikan di badan surat). */
  preheader?: string
  heading: string
  /** Paragraf teks biasa. Dihindarkan dari HTML; gunakan `raw` bila perlu {{ .Variabel }}. */
  paragraphs?: string[]
  /** Kotak ringkasan kecil, mis. venue, tanggal, total. */
  facts?: EmailFact[]
  /** Kode angka besar (mis. kode masuk). */
  code?: string
  button?: EmailButton
  /** Catatan kecil di bawah tombol. */
  note?: string
  /** Alasan penerima mendapat surat ini, di kaki surat. */
  reason?: string
  /** Kirim `{{ .Variabel }}` apa adanya (untuk templat auth server), tanpa di-escape. */
  raw?: boolean
}

export const MAIL_SITE = "https://stadione.pro"
const C = { ink: "#101010", text: "#3A3A3E", muted: "#6B6B70", line: "#E4E2DD", bg: "#F8F7F4", card: "#FFFFFF", brand: "#84102D", boxBg: "#F8F7F4" }
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

export function renderEmail(c: EmailContent): { html: string; text: string } {
  const e = (s: string) => (c.raw ? s : escapeHtml(s))
  const paragraphs = (c.paragraphs ?? []).map(
    (p) => `<p style="margin:0 0 16px;font-size:16px;line-height:26px;color:${C.text};text-align:center;font-family:${FONT}">${e(p)}</p>`
  ).join("")

  const facts = c.facts?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;background:${C.boxBg};border-radius:12px"><tr><td style="padding:8px 20px">
${c.facts.map((f, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:14px;line-height:22px;color:${C.muted};font-family:${FONT}" width="38%" valign="top">${e(f.label)}</td>
<td style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:15px;line-height:22px;font-weight:600;color:${C.ink};font-family:${FONT}" valign="top">${e(f.value)}</td></tr></table>`).join("")}
</td></tr></table>`
    : ""

  const code = c.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td align="center" style="background:${C.boxBg};border-radius:12px;padding:20px;font-size:34px;letter-spacing:10px;font-weight:700;color:${C.ink};font-family:'SFMono-Regular',Menlo,Consolas,monospace">${e(c.code)}</td></tr></table>`
    : ""

  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 8px"><tr><td align="center" bgcolor="${C.brand}" style="border-radius:999px">
<a href="${c.raw ? c.button.url : escapeHtml(c.button.url)}" style="display:inline-block;padding:16px 36px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;font-family:${FONT}">${e(c.button.label)}</a></td></tr></table>`
    : ""

  const note = c.note
    ? `<p style="margin:20px 0 0;font-size:13px;line-height:21px;color:${C.muted};text-align:center;font-family:${FONT}">${e(c.note)}</p>`
    : ""

  const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(c.heading)}</title><style>@media (max-width:480px){.px{padding:36px 22px 32px!important}h1{font-size:24px!important;line-height:30px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
${c.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg}">${e(c.preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.card};border-radius:20px"><tr><td style="padding:44px 40px 40px" class="px">
<p style="margin:0 0 36px;text-align:center"><a href="${MAIL_SITE}"><img src="${MAIL_SITE}/email-templates/logo.png" width="168" height="43" alt="Stadione" style="display:inline-block;border:0;height:auto"></a></p>
<h1 style="margin:0 0 16px;font-size:28px;line-height:34px;font-weight:800;color:${C.ink};text-align:center;font-family:${FONT}">${e(c.heading)}</h1>
${paragraphs}${facts}${code}${button}${note}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td align="center" style="padding:24px 24px 0;font-size:12px;line-height:19px;color:${C.muted};font-family:${FONT}">
${c.reason ? `${e(c.reason)}<br>` : ""}Butuh bantuan? Buka <a href="${MAIL_SITE}/bantuan" style="color:${C.brand};text-decoration:underline">Bantuan Stadione</a>, kami siap 24 jam.<br>
<span style="color:#9A99A1">Stadione &middot; stadione.pro</span>
</td></tr></table>
</td></tr></table></body></html>`

  const text = [
    c.heading, "",
    ...(c.paragraphs ?? []).flatMap((p) => [p, ""]),
    ...(c.facts ?? []).map((f) => `${f.label}: ${f.value}`),
    ...(c.facts?.length ? [""] : []),
    ...(c.code ? [c.code, ""] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ""] : []),
    ...(c.note ? [c.note, ""] : []),
    "--", c.reason ?? "", `Bantuan: ${MAIL_SITE}/bantuan`, "Stadione",
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n")

  return { html, text }
}
