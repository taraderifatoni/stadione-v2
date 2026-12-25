/**
 * Pemandu Stadione: mesin aturan tanpa AI berbayar. Mengenali maksud dari bahasa sehari-hari
 * (singkatan, gaul, salah ketik), memakai data booking/pesanan pengguna sendiri bila ada,
 * lalu memberi jawaban singkat dan tombol ke halaman yang tepat, atau meneruskan ke tim dengan konteks terisi.
 * Ditulis untuk Stadione; tidak menyalin kode produk lain.
 */
import { REF_STATUS_LABEL } from "../topics.ts"

export type IntentId =
  | "cek_booking" | "bayar_belum" | "batal_booking" | "ubah_jadwal" | "cari_lapangan" | "jersey_status" | "jersey_cacat"
  | "jersey_telat" | "refund" | "lupa_sandi" | "daftar_venue" | "mitra_jersey" | "member" | "akademi" | "hubungi_tim"
  | "sapaan" | "terima_kasih"

export interface GuideRef { id: string; label: string; status: string }
export interface GuideContext { bookings: GuideRef[]; orders: GuideRef[] }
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
  hubungi_tim: { tim: 3, hubungi: 2.5, komplain: 3, bicara: 2, chat: 1.5, telepon: 1.5, whatsapp: 1.5, wa: 1.5, bantuan: 2, tolong: 1 },
}
const PHRASES: Record<string, [IntentId, number][]> = {
  "belum datang": [["jersey_telat", 2]], "belum sampai": [["jersey_telat", 2]], "belum terima": [["jersey_telat", 2]],
  "punya lapangan": [["daftar_venue", 3]], "punya venue": [["daftar_venue", 3]], "lupa sandi": [["lupa_sandi", 2]],
  "tidak masuk": [["lupa_sandi", 2.5]], "uang kembali": [["refund", 2]],
  "tidak sesuai": [["jersey_cacat", 2.5]], "salah ukuran": [["jersey_cacat", 3]], "ubah jadwal": [["ubah_jadwal", 2]],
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
  const { intent } = detect(text)
  const loggedIn = ctx !== null
  const lastB = ctx?.bookings[0], lastO = ctx?.orders[0]
  const needLogin = (what: string): GuideReply => ({ intent: intent ?? "tidak_paham", answered: true, text: `Untuk melihat ${what}, silakan masuk dulu supaya saya bisa membaca data Anda sendiri.`, actions: [{ label: "Masuk", href: "/login?redirect=%2Fbantuan" }] })

  switch (intent) {
    case "sapaan": return { intent, answered: true, text: "Halo! Saya pemandu Stadione. Tanya soal booking, pembayaran, jersey, atau akun. Pilih salah satu di bawah atau ketik pertanyaan Anda.", actions: [] }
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
      return { intent, answered: true, text: "Akademi Stadione: daftar anak, pantau kehadiran, dan baca raport. Kalau ada kendala pendaftaran atau raport, teruskan ke tim.", actions: [{ label: "Buka Akademi", href: "/academy" }, TEAM("akademi", "Tanya tim", undefined, text)] }
    case "hubungi_tim":
      return { intent, answered: true, text: "Baik, saya teruskan ke tim. Pilih soalnya dan ceritakan singkat; kami kabari lewat notifikasi dan email begitu dibalas.", actions: [{ label: "Hubungi tim", href: "/bantuan" }] }
    default:
      return { intent: "tidak_paham", answered: false, text: "Maaf, saya belum yakin maksudnya. Coba pilih salah satu di bawah, atau teruskan ke tim dan pertanyaan Anda ikut terkirim.", actions: [TEAM("umum_lainnya", "Teruskan ke tim", undefined, text)] }
  }
}

/** Daftar pilihan cepat di awal percakapan. */
export const GUIDE_CHIPS = ["Cek booking saya", "Sudah bayar, belum terkonfirmasi", "Status jersey saya", "Lupa kata sandi", "Hubungi tim"]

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
