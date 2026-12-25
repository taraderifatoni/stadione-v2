/**
 * Email dari aplikasi (surat transaksional). Semua memakai tata letak yang sama (`layout.ts`).
 * Bahasa: Indonesia yang ramah. Jangan menyebut sistem internal atau penyedia pembayaran.
 * Kembalian siap dipakai `sendMail({ to, subject, ...template })`.
 */
import { renderEmail, MAIL_SITE, type EmailFact } from "./layout"

export interface MailTemplate { subject: string; html: string; text: string }
const abs = (path: string) => (/^https?:\/\//.test(path) ? path : `${MAIL_SITE}${path.startsWith("/") ? "" : "/"}${path}`)
const make = (subject: string, c: Parameters<typeof renderEmail>[0]): MailTemplate => ({ subject, ...renderEmail(c) })
const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`

export function bookingConfirmedEmail(p: { name?: string; venue: string; court?: string; date: string; time: string; total: number; code?: string; link?: string }): MailTemplate {
  const facts: EmailFact[] = [
    { label: "Tempat", value: p.venue }, ...(p.court ? [{ label: "Lapangan", value: p.court }] : []),
    { label: "Tanggal", value: p.date }, { label: "Jam", value: p.time }, { label: "Total", value: rupiah(p.total) },
    ...(p.code ? [{ label: "Kode booking", value: p.code }] : []),
  ]
  return make("Booking kamu sudah pasti", {
    preheader: `${p.venue}, ${p.date} pukul ${p.time}`,
    heading: "Booking kamu sudah pasti",
    paragraphs: [`${p.name ? `Hai ${p.name}, l` : "L"}apangan sudah kami pesankan. Tunjukkan email atau kode booking ini saat tiba.`],
    facts, button: { label: "Lihat booking", url: abs(p.link ?? "/bookings") },
    note: "Mau ganti jadwal? Hubungi tempatnya lewat halaman booking.", reason: "Kamu menerima email ini karena baru saja memesan lapangan di Stadione.",
  })
}

export function merchOrderEmail(p: { name?: string; orderNo: string; items: string; total: number; link?: string }): MailTemplate {
  return make("Pesanan jersey kamu kami terima", {
    preheader: `Pesanan ${p.orderNo} sedang kami siapkan`,
    heading: "Pesanan kamu kami terima",
    paragraphs: [`${p.name ? `Terima kasih, ${p.name}. ` : ""}Desainmu sudah masuk ke antrean produksi. Kabar berikutnya kami kirim saat pesanan dikirim.`],
    facts: [{ label: "Nomor pesanan", value: p.orderNo }, { label: "Pesanan", value: p.items }, { label: "Total", value: rupiah(p.total) }],
    button: { label: "Lacak pesanan", url: abs(p.link ?? "/merch/my") }, reason: "Kamu menerima email ini karena memesan di StadioneMerch.",
  })
}

export function csReplyEmail(p: { name?: string; message: string; link?: string }): MailTemplate {
  return make("Tim Stadione sudah membalas", {
    preheader: p.message.slice(0, 90),
    heading: "Ada balasan untukmu",
    paragraphs: [`${p.name ? `Hai ${p.name}, ` : ""}tim Stadione menulis:`, `“${p.message}”`],
    button: { label: "Buka percakapan", url: abs(p.link ?? "/bantuan") }, reason: "Kamu menerima email ini karena menghubungi Bantuan Stadione.",
  })
}

export function partnerApprovedEmail(p: { name?: string; venue: string; link?: string }): MailTemplate {
  return make("Selamat, venue kamu sudah aktif di Stadione", {
    preheader: `${p.venue} siap menerima booking`,
    heading: "Venue kamu sudah aktif",
    paragraphs: [`${p.name ? `Selamat ${p.name}! ` : ""}${p.venue} sudah disetujui dan bisa dipesan pemain mulai sekarang. Lengkapi lapangan dan harga agar lebih cepat terisi.`],
    button: { label: "Atur venue", url: abs(p.link ?? "/admin") }, reason: "Kamu menerima email ini karena mendaftarkan venue di Stadione.",
  })
}

export function staffInviteEmail(p: { role: string; venue?: string; url: string }): MailTemplate {
  return make("Kamu diundang bergabung di Stadione", {
    preheader: `Undangan sebagai ${p.role}`,
    heading: "Kamu diundang bergabung",
    paragraphs: [`Kamu diundang sebagai ${p.role}${p.venue ? ` di ${p.venue}` : ""}. Satu ketukan untuk menerima.`],
    button: { label: "Terima undangan", url: p.url }, note: "Tautan ini khusus untukmu. Kalau tidak merasa diundang, abaikan saja.",
    reason: "Kamu menerima email ini karena seseorang mengundangmu ke tim di Stadione.",
  })
}

/** Cadangan untuk notifikasi umum (judul, isi, tautan opsional). */
export function notificationEmail(p: { title: string; body: string; link?: string }): MailTemplate {
  return make(p.title, {
    preheader: p.body.slice(0, 90), heading: p.title, paragraphs: [p.body],
    ...(p.link ? { button: { label: "Buka di Stadione", url: abs(p.link) } } : {}), reason: "Kamu menerima email ini karena punya akun di Stadione.",
  })
}
