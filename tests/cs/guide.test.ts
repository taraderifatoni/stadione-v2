import test from "node:test"
import assert from "node:assert/strict"
import { answer, detect, redact, type GuideContext } from "../../src/lib/cs/guide/engine.ts"

const ctx: GuideContext = {
  bookings: [{ id: "b1", label: "GOR Tirtayasa, Min, 27 Des 19.00", status: "pending" }],
  orders: [{ id: "o1", label: "Jersey 4F2A91", status: "paid" }],
}
const cases: [string, string][] = [
  ["cek booking saya dong", "cek_booking"], ["booking gue gimana ya", "cek_booking"], ["status bokingan saya", "cek_booking"],
  ["udh bayar tp blm konfirmasi", "bayar_belum"], ["Saya sudah transfer tapi booking masih pending", "bayar_belum"],
  ["kok saldo kepotong tapi gak terkonfirmasi", "bayar_belum"], ["sudah bayr belum terkonfirmasi kak", "bayar_belum"], ["bayar udah tapi belum ke confirm", "bayar_belum"],
  ["mau batalin booking", "batal_booking"], ["gimana cara cancel booking", "batal_booking"], ["pengen batal aja bookingnya", "batal_booking"],
  ["bisa ganti jam main?", "ubah_jadwal"], ["mau reschedule ke minggu depan", "ubah_jadwal"], ["pindah jadwal booking dong", "ubah_jadwal"],
  ["cari lapangan futsal dekat sini", "cari_lapangan"], ["sewa lapangan badminton murah", "cari_lapangan"], ["ada lapang kosong malam ini?", "cari_lapangan"],
  ["jersey saya sampai mana", "jersey_status"], ["pesanan jersey udah diproduksi blm", "jersey_status"], ["resi jersey dmn", "jersey_status"],
  ["jersey nya cacat sobek di bahu", "jersey_cacat"], ["ukuran jersey salah", "jersey_cacat"], ["jersey luntur pas dicuci", "jersey_cacat"],
  ["jersey belum datang padahal udah lama", "jersey_telat"], ["pesanan jersey telat banget", "jersey_telat"],
  ["mau refund", "refund"], ["uang saya bisa balik gak", "refund"], ["pengembalian dana gmn", "refund"],
  ["lupa password", "lupa_sandi"], ["gak bisa login", "lupa_sandi"], ["lupa sandi gmn caranya", "lupa_sandi"],
  ["saya punya lapangan mau daftar", "daftar_venue"], ["daftarin venue saya", "daftar_venue"],
  ["saya punya konveksi, bisa gabung?", "mitra_jersey"], ["mau jadi vendor sablon jersey", "mitra_jersey"],
  ["info membership gym", "member"], ["paket kunjungan bulanan", "member"],
  ["daftar akademi anak saya", "akademi"], ["raport anak saya mana", "akademi"],
  ["mau komplain ke admin", "hubungi_tim"], ["hubungi cs dong", "hubungi_tim"], ["mau bicara sama petugas", "hubungi_tim"],
  ["halo", "sapaan"], ["Assalamualaikum", "sapaan"], ["makasih ya kak", "terima_kasih"], ["thanks", "terima_kasih"],
  // salah ketik
  ["sudah bayaar tapi blm konfirmsi", "bayar_belum"], ["refudn dong", "refund"], ["cek bokingg saya", "cek_booking"], ["jersy saya sampe mana", "jersey_status"], ["lapangn futsal", "cari_lapangan"],
]
for (const [text, want] of cases) {
  test(`maksud: "${text}" -> ${want}`, () => assert.equal(detect(text).intent, want))
}
test("di luar topik tidak ditebak", () => {
  for (const t of ["cuaca hari ini bagaimana", "siapa presiden", "asdfgh", "berapa 2 tambah 2", ""]) assert.equal(detect(t).intent, null, t)
  const r = answer("cuaca hari ini", ctx)
  assert.equal(r.answered, false)
  assert.ok(r.actions[0].href.startsWith("/bantuan?topik=umum_lainnya"))
})
test("status bayar memakai booking asli dan meneruskan dengan konteks terisi", () => {
  const r = answer("udah bayar tp blm konfirmasi", ctx)
  assert.match(r.text, /Menunggu pembayaran/)
  const h = r.actions.find((a) => a.href.includes("ref=b1"))!
  assert.ok(h.href.includes("topik=booking_bayar") && h.href.includes("pesan="))
})
test("booking terkonfirmasi: menenangkan, tanpa meneruskan", () => {
  const r = answer("udah bayar belum konfirmasi", { ...ctx, bookings: [{ id: "b1", label: "GOR A", status: "confirmed" }] })
  assert.match(r.text, /sudah terkonfirmasi/i)
  assert.ok(!r.actions.some((a) => a.href.startsWith("/bantuan")))
})
test("pertanyaan pribadi tanpa login diminta masuk, tanpa membocorkan apa pun", () => {
  const r = answer("jersey saya sampai mana", null)
  assert.match(r.text, /masuk/i)
  assert.ok(r.actions[0].href.startsWith("/login"))
})
test("jawaban tidak menyebut istilah internal", () => {
  for (const [t] of cases) assert.ok(!/doku|supabase|midtrans/i.test(answer(t, ctx).text))
})
test("redaksi nomor dan email", () => {
  assert.equal(redact("hubungi 0812-3456-7890 atau a@b.co ya"), "hubungi [nomor] atau [email] ya")
})
