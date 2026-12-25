/**
 * Pemandu Stadione: mesin aturan tanpa AI berbayar. Mengenali maksud dari bahasa sehari-hari
 * (singkatan, gaul, salah ketik), memakai data booking/pesanan pengguna sendiri bila ada,
 * lalu memberi jawaban singkat dan tombol ke halaman yang tepat, atau meneruskan ke tim dengan konteks terisi.
 * Ditulis untuk Stadione; tidak menyalin kode produk lain.
 */
import { REF_STATUS_LABEL } from "../topics.ts"
import type { GuideContext, GuideRef, VendorState } from "./context.ts"
export type { GuideContext, GuideRef } from "./context.ts"

export type IntentId =
  | "cek_booking" | "bayar_belum" | "batal_booking" | "ubah_jadwal" | "cari_lapangan" | "jersey_status" | "jersey_cacat"
  | "jersey_telat" | "refund" | "lupa_sandi" | "daftar_venue" | "mitra_jersey" | "member" | "akademi" | "hubungi_tim"
  | "venue_hari_ini" | "venue_pending" | "venue_atur" | "rekening" | "vendor_pesanan" | "admin_antrean" | "chat_masuk"
  | "sapaan" | "terima_kasih"

export interface GuideAction { label: string; href: string }
export interface GuideReply { intent: IntentId | "tidak_paham"; text: string; actions: GuideAction[]; answered: boolean }

// ---- Normalisasi: gaul, singkatan, dan ejaan lain dipetakan ke satu kata baku ----
const CANON: Record<string, string> = {
  gak: "tidak", ga: "tidak", nggak: "tidak", ngga: "tidak", enggak: "tidak", tdk: "tidak", tak: "tidak", gk: "tidak",
  udh: "sudah", udah: "sudah", sdh: "sudah", sudh: "sudah", dah: "sudah", telah: "sudah",
  blm: "belum", belom: "belum", blum: "belum", belumm: "belum",
  byr: "bayar", bayr: "bayar", pembayaran: "bayar", dibayar: "bayar", membayar: "bayar", bayarnya: "bayar", tf: "bayar", trf: "bayar", transfer: "bayar", transferan: "bayar", ditransfer: "bayar",
  gmn: "bagaimana", gimana: "bagaimana", gmna: "bagaimana", bgmn: "bagaimana", gmana: "bagaimana", caranya: "bagaimana", cara: "bagaimana",
  brp: "berapa", dmn: "dimana", dimn: "dimana", kpn: "kapan", yg: "yang", dgn: "dengan", jd: "jadi", utk: "untuk", krn: "karena",
  lpgn: "lapangan", lapang: "lapangan", lapngan: "lapangan", lap: "lapangan", gor: "lapangan", venue: "venue",
  bkng: "booking", bokingan: "booking", boking: "booking", bokin: "booking", bookingan: "booking", pesan: "pesan", reservasi: "booking", sewa: "sewa", nyewa: "sewa", menyewa: "sewa",
  psn: "pesanan", pesenan: "pesanan", pesananku: "pesanan", orderan: "pesanan", order: "pesanan",
  jrsy: "jersey", jersi: "jersey", jerseyku: "jersey", kaos: "jersey", baju: "jersey", seragam: "jersey",
  sampe: "sampai", smpe: "sampai", sampai: "sampai", nyampe: "sampai", dikirim: "kirim", pengiriman: "kirim", ngirim: "kirim", resi: "resi",
  tlg: "tolong", pls: "tolong", plis: "tolong", mohon: "tolong",
  batalin: "batal", cancel: "batal", cancle: "batal", canel: "batal", dibatalkan: "batal", membatalkan: "batal", batalkan: "batal", dibatalin: "batal", kebatal: "batal",
  resched: "reschedule", ubah: "ubah", ganti: "ubah", ngubah: "ubah", mengubah: "ubah", diubah: "ubah", pindah: "ubah", mundur: "ubah", majuin: "ubah", digeser: "ubah", geser: "ubah",
  balikin: "refund", pengembalian: "refund", kembalikan: "refund", dikembalikan: "refund", refunds: "refund",
  kepotong: "terpotong", dipotong: "terpotong", terdebet: "terpotong", kedebet: "terpotong",
  telat: "terlambat", lambat: "terlambat", kelamaan: "terlambat", lama: "terlambat", lamaa: "terlambat",
  rusak: "cacat", sobek: "cacat", luntur: "cacat", bolong: "cacat", jelek: "cacat", ketinggalan: "cacat",
  password: "sandi", pw: "sandi", katasandi: "sandi", pass: "sandi",
  login: "masuk", signin: "masuk", cs: "tim", admin: "tim", petugas: "tim", operator: "tim", manusia: "tim", orang: "tim", staf: "tim", staff: "tim",
  komplen: "komplain", keluhan: "komplain", protes: "komplain", ngeluh: "komplain", kecewa: "komplain",
  membership: "member", keanggotaan: "member", gym: "member", fitness: "member",
  rapor: "raport", raport: "raport", sekolah: "akademi",
  makasih: "terimakasih", thanks: "terimakasih", thx: "terimakasih", tengkyu: "terimakasih", mksh: "terimakasih", terima: "terima",
  halo: "halo", hai: "halo", hi: "halo", hello: "halo", hallo: "halo", p: "halo", assalamualaikum: "halo", pagi: "halo", siang: "halo", malam: "halo", sore: "halo", permisi: "halo", tes: "halo", test: "halo",
  konfirm: "konfirmasi", terkonfirmasi: "konfirmasi", dikonfirmasi: "konfirmasi", konfirmasinya: "konfirmasi", confirm: "konfirmasi",
  tertunda: "pending", nunggu: "menunggu", ditunggu: "menunggu", menunggu: "menunggu",
  pesan_: "pesan",
}

const STOP = new Set(["saya", "aku", "gue", "gw", "kak", "min", "mas", "mba", "mbak", "dong", "deh", "nih", "sih", "ya", "yah", "kok", "lah", "banget", "bgt", "aja", "saja", "di", "ke", "dari", "dan", "atau", "itu", "ini", "apa", "apakah", "bisa", "mau", "ingin", "pengen", "pingin", "mohon", "boleh", "kah", "nya", "yang", "untuk", "dengan", "jadi"])

export function normalize(input: string): string[] {
  const t = input.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/(.)\1{2,}/g, "$1$1").replace(/\s+/g, " ").trim()
  return t.split(" ").filter(Boolean).map((w) => CANON[w] ?? CANON[w.replace(/(.)\1+/g, "$1")] ?? w).filter((w) => !STOP.has(w))
}

function dist(a: string, b: string): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > 2) return 3
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    {
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1) // dua huruf tertukar
  }
  return dp[a.length][b.length]
}

/** Kata cocok persis, atau salah ketik 1 huruf (kata >= 5 huruf) / 2 huruf (>= 9 huruf). */
function hit(token: string, kw: string): boolean {
  if (token === kw) return true
  const tol = kw.length >= 9 ? 2 : kw.length >= 5 ? 1 : 0
  return tol > 0 && dist(token, kw) <= tol
}

// ---- Maksud: kata kunci berbobot (kata sudah baku) ----
const INTENTS: Record<Exclude<IntentId, "sapaan" | "terima_kasih">, Record<string, number>> = {
  cek_booking: { booking: 2.5, jadwal: 1.5, status: 1.5, cek: 1.5, lihat: 1, main: 1 },
  bayar_belum: { bayar: 2, belum: 1.5, konfirmasi: 2.5, pending: 2.5, menunggu: 1.5, terpotong: 2.5, lunas: 1.5, sudah: 1, tagihan: 1.5, invoice: 1.5, qris: 1.5, virtual: 1, error: 1, gagal: 2 },
  batal_booking: { batal: 3, booking: 1, hapus: 1.5 },
  ubah_jadwal: { ubah: 2.5, jadwal: 2, reschedule: 3, jam: 1.5, tanggal: 1.5, hari: 0.5 },
  cari_lapangan: { cari: 2, lapangan: 2.5, futsal: 2, badminton: 2, basket: 2, voli: 2, tenis: 2, padel: 2, sewa: 2.5, dekat: 1.5, murah: 1.5, kosong: 1.5, tersedia: 1.5, pesan: 1 },
  jersey_status: { jersey: 2.5, pesanan: 1.5, status: 1.5, sampai: 1.5, kirim: 1.5, produksi: 2, resi: 2, kapan: 1, dimana: 1.5, tracking: 2 },
  jersey_cacat: { cacat: 3.5, salah: 2, ukuran: 1.5, sesuai: 1, jersey: 1, retur: 2.5, kurang: 1, tidak: 0.3 },
  jersey_telat: { terlambat: 3, jersey: 1, pesanan: 1, belum: 1, datang: 2, sampai: 1 },
  refund: { refund: 3.5, uang: 1.5, dana: 1.5, kembali: 1.5, balik: 1.5, terpotong: 1 },
  lupa_sandi: { lupa: 2.5, sandi: 3.5, masuk: 2, akun: 1.5, reset: 2, verifikasi: 1.5, email: 1, otp: 2 },
  daftar_venue: { venue: 2.5, pengelola: 2.5, mitra: 1.5, daftar: 1.5, pemilik: 2, punya: 1, lapangan: 1, gabung: 1.5, pasang: 1 },
  mitra_jersey: { konveksi: 3.5, vendor: 3, produksi: 1.5, mitra: 1.5, jersey: 1, percetakan: 3, sablon: 3, printing: 2.5 },
  member: { member: 3.5, paket: 1.5, kunjungan: 2, bulanan: 1.5, kartu: 1 },
  akademi: { akademi: 3.5, anak: 2.5, raport: 3.5, daftar: 0.5, pelatih: 1, kelas: 1.5, murid: 2 },
  venue_hari_ini: { pelanggan: 1.5, jadwal: 1, booking: 1, ramai: 2, venue: 1, lapangan: 0.5 },
  venue_pending: { pelanggan: 2, venue: 1.5, pending: 1.5, belum: 1, bayar: 1, menunggu: 1 },
  venue_atur: { harga: 2.5, atur: 2, tambah: 1.5, lapangan: 1, buka: 1, checklist: 2, onboarding: 2, tutup: 1 },
  rekening: { rekening: 3.5, pencairan: 3.5, cair: 2.5, payout: 3.5, saldo: 1.5, bank: 1.5 },
  vendor_pesanan: { selesaikan: 3, deadline: 3, produksi: 1.5, qc: 2, antrean: 1.5, vendor: 1.5, mitra: 1, pesanan: 1, orderan: 1 },
  admin_antrean: { ditindak: 3.5, antrean: 2.5, pengajuan: 2.5, mendesak: 2.5, ringkasan: 2, perlu: 1 },
  chat_masuk: { dibalas: 3, balas: 2.5, pertanyaan: 1.5, pelanggan: 1.5, kotak: 2, bantuan: 0.5 },
  hubungi_tim: { tim: 3, hubungi: 2.5, komplain: 3, bicara: 2, chat: 1.5, telepon: 1.5, whatsapp: 1.5, wa: 1.5, bantuan: 2, tolong: 1 },
}
const PHRASES: Record<string, [IntentId, number][]> = {
  "belum datang": [["jersey_telat", 2]], "belum sampai": [["jersey_telat", 2]], "belum terima": [["jersey_telat", 2]],
  "punya lapangan": [["daftar_venue", 3]], "punya venue": [["daftar_venue", 3]], "lupa sandi": [["lupa_sandi", 2]],
  "tidak masuk": [["lupa_sandi", 2.5]], "uang kembali": [["refund", 2]],
  "tidak sesuai": [["jersey_cacat", 2.5]], "salah ukuran": [["jersey_cacat", 3]], "ubah jadwal": [["ubah_jadwal", 2]],
  "hari ini": [["venue_hari_ini", 2]], "belum bayar": [["venue_pending", 1.5]], "atur harga": [["venue_atur", 3]], "tambah lapangan": [["venue_atur", 3]], "jam buka": [["venue_atur", 3]],
  "perlu diselesaikan": [["vendor_pesanan", 2]], "harus diselesaikan": [["vendor_pesanan", 2]], "pesanan masuk": [["vendor_pesanan", 2]], "pesanan baru": [["vendor_pesanan", 2]], "perlu ditindak": [["admin_antrean", 3]],
  "belum dibalas": [["chat_masuk", 2.5]],
  "booking saya": [["cek_booking", 1.5]], "sudah bayar": [["bayar_belum", 2.5]], "belum konfirmasi": [["bayar_belum", 2.5]],
  "tidak terkonfirmasi": [["bayar_belum", 2.5]], "booking hilang": [["bayar_belum", 2]], "mau batal": [["batal_booking", 1.5]],
}

const THRESHOLD = 2.4

export function detect(text: string): { intent: IntentId | null; score: number; tokens: string[] } {
  const tokens = normalize(text)
  if (!tokens.length) return { intent: null, score: 0, tokens }
  const joined = tokens.join(" ")
  if (tokens.every((t) => t === "terimakasih" || t === "terima" || t === "kasih" || t === "oke" || t === "ok" || t === "siap")) {
    if (tokens.some((t) => t === "terimakasih" || t === "kasih")) return { intent: "terima_kasih", score: 9, tokens }
  }
  if (tokens.every((t) => t === "halo")) return { intent: "sapaan", score: 9, tokens }
  const scores = new Map<IntentId, number>()
  for (const [id, kws] of Object.entries(INTENTS) as [IntentId, Record<string, number>][]) {
    let s = 0
    for (const [kw, w] of Object.entries(kws)) if (tokens.some((t) => hit(t, kw))) s += w
    if (s) scores.set(id, s)
  }
  for (const [phrase, adds] of Object.entries(PHRASES)) if (joined.includes(phrase)) for (const [id, w] of adds) scores.set(id, (scores.get(id) ?? 0) + w)
  // Kata "jersey" memindahkan pesanan ke sisi Merch; tanpa itu "pesanan" berarti booking.
  const jersey = tokens.some((t) => hit(t, "jersey"))
  if (!jersey) { for (const id of ["jersey_status", "jersey_cacat", "jersey_telat"] as IntentId[]) if (scores.has(id)) scores.set(id, scores.get(id)! * 0.45) }
  if (jersey) { for (const id of ["cek_booking", "bayar_belum", "batal_booking", "ubah_jadwal"] as IntentId[]) if (scores.has(id)) scores.set(id, scores.get(id)! * 0.6) }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1])
  if (!ranked.length || ranked[0][1] < THRESHOLD) return { intent: null, score: ranked[0]?.[1] ?? 0, tokens }
  return { intent: ranked[0][0], score: ranked[0][1], tokens }
}

// ---- Jawaban ----
const handoff = (topic: string, ref?: GuideRef, msg?: string): string => {
  const q = new URLSearchParams({ topik: topic })
  if (ref) q.set("ref", ref.id)
  if (msg) q.set("pesan", msg.slice(0, 300))
  return `/bantuan?${q.toString()}`
}
const status = (s: string) => REF_STATUS_LABEL[s] ?? s
const TEAM = (topic: string, label = "Teruskan ke tim", ref?: GuideRef, msg?: string): GuideAction => ({ label, href: handoff(topic, ref, msg) })

export function answer(text: string, ctx: GuideContext | null): GuideReply {
  let { intent } = detect(text)
  // Pengelola venue yang bertanya "booking hari ini" maksudnya booking di venue-nya, bukan booking pribadinya.
  if ((intent === "cek_booking" || intent === "venue_hari_ini") && ctx?.venue && /hari ini/i.test(text)) intent = "venue_hari_ini"
  if (intent === "venue_hari_ini" && !ctx?.venue && ctx && /hari ini/i.test(text) && !/pelanggan|venue|lapangan saya/i.test(text)) intent = "cek_booking"
  const loggedIn = ctx !== null
  const lastB = ctx?.bookings[0], lastO = ctx?.orders[0]
  const gate = (need: string): GuideReply => ({ intent: intent ?? "tidak_paham", answered: true, text: `Informasi itu khusus ${need}. Untuk akun Anda saya bisa bantu soal booking, pesanan, dan akun.`, actions: [] })
  const needLogin = (what: string): GuideReply => ({ intent: intent ?? "tidak_paham", answered: true, text: `Untuk melihat ${what}, silakan masuk dulu supaya saya bisa membaca data Anda sendiri.`, actions: [{ label: "Masuk", href: "/login?redirect=%2Fbantuan" }] })

  switch (intent) {
    case "venue_hari_ini": {
      if (!loggedIn) return needLogin("data venue")
      if (!ctx!.venue) return gate("pengelola venue")
      const list = ctx!.venue.today
      if (!list.length) return { intent, answered: true, text: "Saya tidak menemukan venue di akun Anda.", actions: [] }
      const lines = list.slice(0, 3).map((t) => `${t.name}: ${t.total ? `${t.total} booking hari ini${t.next ? `, berikutnya pukul ${t.next.replace(":", ".")}` : ""}` : "belum ada booking hari ini"}`)
      const more = list.length > 3 ? ` Dan ${list.length - 3} venue lain di ruang kerja.` : ""
      return { intent, answered: true, text: `${lines.join(". ")}.${more}`, actions: list.slice(0, 2).map((t) => ({ label: `Booking ${t.name}`, href: `/admin/w/${t.slug}/bookings` })) }
    }
    case "venue_pending": {
      if (!loggedIn) return needLogin("data venue")
      if (!ctx!.venue) return gate("pengelola venue")
      const withPending = ctx!.venue.today.filter((t) => t.pending !== undefined)
      if (!withPending.length) return gate("pemilik dan manajer venue")
      const total = withPending.reduce((n, t) => n + (t.pending ?? 0), 0)
      return { intent, answered: true, text: total ? `Ada ${total} booking hari ini yang masih menunggu pembayaran: ${withPending.filter((t) => t.pending).map((t) => `${t.name} (${t.pending})`).join(", ")}. Slot yang tidak dibayar dilepas otomatis.` : "Tidak ada booking hari ini yang menunggu pembayaran.", actions: withPending.slice(0, 2).map((t) => ({ label: `Booking ${t.name}`, href: `/admin/w/${t.slug}/bookings` })) }
    }
    case "venue_atur": {
      if (!loggedIn) return needLogin("ruang kerja venue")
      if (!ctx!.venue) return gate("pengelola venue")
      const t = ctx!.venue.today[0]
      return { intent, answered: true, text: "Lapangan, harga, dan jam buka diatur di ruang kerja venue. Pilihannya berupa daftar, jadi tidak perlu mengetik angka.", actions: t ? [{ label: `Atur lapangan ${t.name}`, href: `/admin/w/${t.slug}/courts` }] : [] }
    }
    case "rekening": {
      if (!loggedIn) return needLogin("rekening pencairan")
      const venueOwner = !!ctx!.venue && ctx!.venue.payoutSetCount !== undefined, vendorOwner = !!ctx!.vendor && ctx!.vendor.payoutSet !== undefined
      if (!venueOwner && !vendorOwner) return gate("pemilik mitra")
      const parts: string[] = []; const actions: GuideAction[] = []
      if (venueOwner) {
        const v = ctx!.venue!; const ok = (v.payoutSetCount ?? 0) >= v.ownerCount
        parts.push(ok ? "Rekening pencairan venue Anda sudah terisi" : "Rekening pencairan venue Anda belum lengkap")
        const t = v.today[0]; if (t) actions.push({ label: "Atur rekening venue", href: `/admin/w/${t.slug}/settings` })
      }
      if (vendorOwner) { parts.push(ctx!.vendor!.payoutSet ? "Rekening pencairan vendor Anda sudah terisi" : "Rekening pencairan vendor Anda belum diisi"); actions.push({ label: "Atur rekening vendor", href: "/merch/partner" }) }
      return { intent, answered: true, text: `${parts.join(". ")}. Nomor rekening tidak pernah ditampilkan lengkap, hanya empat digit terakhir di halaman pengaturan.`, actions }
    }
    case "vendor_pesanan": {
      if (!loggedIn) return needLogin("pesanan produksi")
      if (!ctx!.vendor) return gate("mitra produksi Merch")
      const L: Record<string, string> = { accepted: "baru diterima", in_production: "dalam produksi", qc: "menunggu QC", qc_failed: "QC gagal, perlu produksi ulang" }
      const rows = ctx!.vendor.toFinish.filter((x: VendorState) => x.count > 0)
      const total = rows.reduce((n, x) => n + x.count, 0)
      const txt = total ? `Pesanan yang perlu diselesaikan: ${rows.map((x) => `${x.count} ${L[x.state] ?? x.state}`).join(", ")}.` : "Tidak ada pesanan yang menunggu Anda saat ini."
      return { intent, answered: true, text: `${txt}${ctx!.vendor.shipped ? ` ${ctx!.vendor.shipped} pesanan sudah dikirim dan menunggu diterima.` : ""}`, actions: [{ label: "Buka halaman mitra", href: "/merch/partner" }] }
    }
    case "admin_antrean": {
      if (!loggedIn) return needLogin("antrean admin")
      if (!ctx!.admin) return gate("admin")
      const a = ctx!.admin; const parts: string[] = []
      if (a.pendingApplications !== undefined) parts.push(`${a.pendingApplications} pengajuan venue menunggu`)
      if (a.paymentIssues !== undefined) parts.push(`${a.paymentIssues} masalah pembayaran terbuka`)
      parts.push(`${a.chats.open} percakapan pelanggan terbuka${a.chats.overdue ? `, ${a.chats.overdue} lewat target balasan` : ""}`)
      return { intent, answered: true, text: `${parts.join("; ")}.`, actions: [...(a.pendingApplications ? [{ label: "Pengajuan venue", href: "/admin/venue-applications" }] : []), { label: "Kotak masuk bantuan", href: "/admin/cs" }] }
    }
    case "chat_masuk": {
      if (!loggedIn) return { intent, answered: true, text: "Balasan tim muncul di notifikasi dan email Anda, serta di halaman Bantuan setelah masuk.", actions: [{ label: "Masuk", href: "/login?redirect=%2Fbantuan" }] }
      const sets: { n: string; c: { open: number; overdue: number }; href: string }[] = []
      if (ctx!.venue) sets.push({ n: "venue", c: ctx!.venue.chats, href: `/admin/w/${ctx!.venue.today[0]?.slug ?? ""}/bantuan` })
      if (ctx!.vendor) sets.push({ n: "Merch", c: ctx!.vendor.chats, href: "/merch/partner/bantuan" })
      if (ctx!.admin) sets.push({ n: "semua", c: ctx!.admin.chats, href: "/admin/cs" })
      if (!sets.length) return { intent, answered: true, text: "Balasan tim muncul lewat notifikasi dan email Anda, dan semua percakapan ada di halaman Bantuan.", actions: [{ label: "Buka Bantuan", href: "/bantuan" }] }
      return { intent, answered: true, text: sets.map((x) => `${x.n}: ${x.c.open} percakapan terbuka${x.c.overdue ? `, ${x.c.overdue} lewat target balasan` : ""}`).join(". ") + ".", actions: sets.map((x) => ({ label: `Buka kotak masuk ${x.n}`, href: x.href })) }
    }
    case "sapaan": return { intent, answered: true, text: "Halo! Saya pemandu Stadione, siap membantu kapan saja. Tanya soal booking, pembayaran, jersey, atau akun. Pilih salah satu di bawah atau ketik pertanyaan Anda.", actions: [] }
    case "terima_kasih": return { intent, answered: true, text: "Sama-sama. Senang bisa membantu, selamat bermain!", actions: [] }
    case "cek_booking":
      if (!loggedIn) return needLogin("booking Anda")
      if (!lastB) return { intent, answered: true, text: "Anda belum punya booking. Cari lapangan dan pilih jam main yang cocok.", actions: [{ label: "Cari lapangan", href: "/venues" }] }
      return { intent, answered: true, text: `Booking terbaru Anda: ${lastB.label}. Statusnya ${status(lastB.status)}.${ctx!.bookings.length > 1 ? ` Ada ${ctx!.bookings.length - 1} booking lain di Booking Saya.` : ""}`, actions: [{ label: "Buka Booking Saya", href: "/my-bookings" }] }
    case "bayar_belum":
      if (!loggedIn) return needLogin("status pembayaran")
      if (!lastB) return { intent, answered: true, text: "Saya tidak melihat booking atas akun ini. Kalau Anda memesan dengan akun lain, masuk dengan akun itu. Kalau yakin sudah membayar, teruskan ke tim.", actions: [TEAM("booking_bayar", "Teruskan ke tim", undefined, text)] }
      if (["confirmed", "paid", "ongoing", "completed"].includes(lastB.status)) return { intent, answered: true, text: `Kabar baik: ${lastB.label} sudah ${status(lastB.status).toLowerCase()}. Tunjukkan booking dari Booking Saya saat datang.`, actions: [{ label: "Buka Booking Saya", href: "/my-bookings" }] }
      if (lastB.status === "pending") return { intent, answered: true, text: `${lastB.label} masih Menunggu pembayaran, artinya pembayaran belum kami terima. Konfirmasi berjalan otomatis dalam hitungan menit setelah bayar. Kalau Anda sudah membayar lebih dari 15 menit lalu, teruskan ke tim, booking ini sudah saya sertakan.`, actions: [{ label: "Lihat dan bayar", href: "/my-bookings" }, TEAM("booking_bayar", "Sudah bayar, teruskan ke tim", lastB, text)] }
      return { intent, answered: true, text: `${lastB.label} berstatus ${status(lastB.status)}. Kalau Anda merasa sudah membayar, teruskan ke tim agar kami cek.`, actions: [TEAM("booking_bayar", "Teruskan ke tim", lastB, text)] }
    case "batal_booking":
      if (!loggedIn) return needLogin("booking yang akan dibatalkan")
      return { intent, answered: true, text: lastB ? `Untuk membatalkan ${lastB.label}, buka Booking Saya dan pilih Batalkan. Kalau tombolnya tidak ada atau Anda sudah membayar, teruskan ke tim.` : "Anda belum punya booking aktif untuk dibatalkan.", actions: lastB ? [{ label: "Buka Booking Saya", href: "/my-bookings" }, TEAM("booking_batal", "Teruskan ke tim", lastB, text)] : [] }
    case "ubah_jadwal":
      return { intent, answered: true, text: "Ubah jadwal bergantung pada ketersediaan lapangan, jadi tim yang mengaturnya. Kirim permintaan dengan booking Anda, kami carikan jam pengganti.", actions: [TEAM("booking_jadwal", "Minta ubah jadwal", lastB, text)] }
    case "cari_lapangan":
      return { intent, answered: true, text: "Cari lapangan sesuai olahraga dan kota, lihat jam yang kosong, lalu pesan langsung.", actions: [{ label: "Cari lapangan", href: "/venues" }] }
    case "jersey_status":
    case "jersey_telat":
      if (!loggedIn) return needLogin("pesanan jersey Anda")
      if (!lastO) return { intent, answered: true, text: "Saya belum melihat pesanan jersey atas akun ini. Mau mulai merancang jersey?", actions: [{ label: "Buka Studio jersey", href: "/merch/studio" }] }
      return { intent, answered: true, text: `Pesanan jersey terbaru Anda: ${lastO.label}, statusnya ${status(lastO.status)}.${intent === "jersey_telat" ? " Kalau sudah lewat dari perkiraan, saya teruskan ke tim agar dicek ke mitra produksi." : " Tahapnya juga terlihat di halaman Akun Merch."}`, actions: [{ label: "Buka Akun Merch", href: "/merch/my" }, ...(intent === "jersey_telat" ? [TEAM("merch_terlambat", "Teruskan ke tim", lastO, text)] : [])] }
    case "jersey_cacat":
      if (!loggedIn) return needLogin("pesanan jersey Anda")
      return { intent, answered: true, text: "Mohon maaf soal itu. Teruskan ke tim, kami hubungkan langsung ke mitra produksi untuk perbaikan atau penggantian. Pesanan Anda otomatis ikut terlampir.", actions: [TEAM("merch_cacat", "Laporkan ke tim", lastO, text)] }
    case "refund":
      return { intent, answered: true, text: "Pengembalian dana diproses tim setelah dicek. Ceritakan singkat dan pilih pesanan yang dimaksud, kami kabari lewat notifikasi dan email.", actions: [TEAM(lastO && /jersey|merch/i.test(text) ? "merch_refund" : "booking_bayar", "Ajukan ke tim", lastO && /jersey|merch/i.test(text) ? lastO : lastB, text)] }
    case "lupa_sandi":
      return { intent, answered: true, text: "Di halaman Masuk pilih Lupa sandi, lalu ikuti tautan yang dikirim ke email Anda. Kalau email tidak masuk, cek folder spam.", actions: [{ label: "Buka halaman Masuk", href: "/login" }, TEAM("umum_akun", "Masih gagal, hubungi tim", undefined, text)] }
    case "daftar_venue":
      return { intent, answered: true, text: "Punya lapangan? Daftarkan venue Anda di Stadione: isi data singkat, tim kami cek, lalu Anda bisa mengatur lapangan dan harga sendiri.", actions: [{ label: "Daftar sebagai pengelola", href: "/mitra/venue" }] }
    case "mitra_jersey":
      return { intent, answered: true, text: "Punya usaha konveksi atau sablon? Gabung sebagai mitra produksi jersey Stadione Merch.", actions: [{ label: "Jadi mitra Merch", href: "/merch/mitra" }] }
    case "member":
      return { intent, answered: true, text: "Untuk membership dan paket kunjungan, tersedia di venue yang menyediakannya. Kalau ada kendala pada member Anda, teruskan ke tim.", actions: [{ label: "Lihat fitness", href: "/fitness" }, TEAM("member", "Tanya tim", undefined, text)] }
    case "akademi":
      if (ctx?.parent) return { intent, answered: true, text: `Anda terdaftar sebagai wali dari ${ctx.parent.children} anak. Perkembangan dan raport mereka ada di halaman Anak.`, actions: [{ label: "Buka halaman Anak", href: "/profile/children" }] }
      if (ctx?.coach?.venues.length) return { intent, answered: true, text: "Sebagai pelatih, jadwal dan raport akademi ada di ruang kerja venue Anda.", actions: ctx.coach.venues.slice(0, 2).map((v) => ({ label: `Akademi ${v.name}`, href: `/admin/w/${v.slug}/academy` })) }
      return { intent, answered: true, text: "Akademi Stadione: daftar anak, pantau kehadiran, dan baca raport. Kalau ada kendala pendaftaran atau raport, teruskan ke tim.", actions: [{ label: "Buka Akademi", href: "/academy" }, TEAM("akademi", "Tanya tim", undefined, text)] }
    case "hubungi_tim":
      return { intent, answered: true, text: "Baik. Pilih soalnya dan ceritakan singkat. Pertanyaan Anda akan tercatat, dan tim mengabari lewat notifikasi dan email begitu ada balasan.", actions: [{ label: "Hubungi tim", href: "/bantuan" }] }
    default:
      return { intent: "tidak_paham", answered: false, text: "Maaf, saya belum yakin maksudnya. Coba pilih salah satu di bawah, atau teruskan ke tim dan pertanyaan Anda ikut terkirim.", actions: [TEAM("umum_lainnya", "Teruskan ke tim", undefined, text)] }
  }
}

/** Daftar pilihan cepat di awal percakapan. */
export const GUIDE_CHIPS = ["Cek booking saya", "Sudah bayar, belum terkonfirmasi", "Status jersey saya", "Lupa kata sandi", "Hubungi tim"]

/** Pilihan cepat sesuai peran: pengelola, vendor, dan admin mendapat pilihan kerjanya sendiri. */
export function chipsFor(ctx: GuideContext | null): string[] {
  if (!ctx) return ["Cari lapangan", "Lupa kata sandi", "Daftar sebagai pengelola venue", "Hubungi tim"]
  const c: string[] = []
  if (ctx.venue) c.push("Booking hari ini", ...(ctx.venue.today.some((t) => t.pending !== undefined) ? ["Pelanggan belum bayar"] : []))
  if (ctx.vendor) c.push("Pesanan yang harus diselesaikan")
  if (ctx.admin) c.push("Yang perlu ditindak")
  if (ctx.venue || ctx.vendor || ctx.admin) c.push("Pertanyaan pelanggan belum dibalas")
  return [...c, ...GUIDE_CHIPS].slice(0, 7)
}

/** Hapus nomor telepon, email, dan angka panjang sebelum teks pertanyaan disimpan untuk tim. */
export function redact(text: string): string {
  return text.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]").replace(/\+?\d[\d\s().-]{7,}\d/g, "[nomor]").slice(0, 300)
}

const TOPIC_OF: Partial<Record<IntentId, string>> = {
  cek_booking: "booking_bayar", bayar_belum: "booking_bayar", batal_booking: "booking_batal", ubah_jadwal: "booking_jadwal",
  jersey_status: "merch_status", jersey_telat: "merch_terlambat", jersey_cacat: "merch_cacat", refund: "merch_refund",
  lupa_sandi: "umum_akun", member: "member", akademi: "akademi",
}
/** Tautan "Belum terbantu": ke tim dengan topik, pesanan terbaru, dan pertanyaan terisi. */
export function notHelpfulHref(intent: IntentId | "tidak_paham", text: string, ctx: GuideContext | null): string {
  const topic = TOPIC_OF[intent as IntentId] ?? "umum_lainnya"
  const ref = topic.startsWith("merch") ? ctx?.orders[0] : topic.startsWith("booking") ? ctx?.bookings[0] : undefined
  return handoff(topic, ref, text)
}
