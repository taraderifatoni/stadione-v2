// Membuat templat email akun untuk auth server (GoTrue) dari tata letak yang sama dengan email aplikasi.
// Jalankan: node scripts/email/build-auth-templates.mjs   -> public/email-templates/*.html + subjects.json
import { renderEmail } from "../../src/lib/mail/layout.ts"
import { writeFileSync, mkdirSync } from "node:fs"

const out = new URL("../../public/email-templates/", import.meta.url)
mkdirSync(out, { recursive: true })
const ignore = "Kalau bukan kamu yang meminta ini, abaikan saja email ini. Akunmu tetap aman."

const T = {
  confirmation: { subject: "Verifikasi email kamu di Stadione", c: {
    preheader: "Satu ketukan untuk memverifikasi email kamu", heading: "Satu langkah lagi",
    paragraphs: ["Verifikasi email supaya kamu bisa memakai promo, menukar poin, dan menarik saldo. Kamu tetap bisa memakai Stadione seperti biasa."],
    button: { label: "Verifikasi email", url: "{{ .ConfirmationURL }}" }, note: "Tautan berlaku 24 jam. Kalau kamu tidak mendaftar di Stadione, abaikan email ini.",
    reason: "Kamu menerima email ini karena mendaftar di Stadione." } },
  recovery: { subject: "Atur ulang kata sandi Stadione", c: {
    preheader: "Buat kata sandi baru dengan satu ketukan", heading: "Atur ulang kata sandi",
    paragraphs: ["Kami menerima permintaan untuk mengganti kata sandi akunmu. Ketuk tombol di bawah untuk membuat yang baru."],
    button: { label: "Buat kata sandi baru", url: "{{ .ConfirmationURL }}" }, note: ignore,
    reason: "Kamu menerima email ini karena ada permintaan atur ulang kata sandi di Stadione." } },
  magic_link: { subject: "Link masuk ke Stadione", c: {
    preheader: "Masuk tanpa kata sandi", heading: "Masuk ke Stadione",
    paragraphs: ["Ketuk tombol di bawah untuk masuk. Tidak perlu kata sandi."],
    button: { label: "Masuk sekarang", url: "{{ .ConfirmationURL }}" }, note: `Tautan hanya bisa dipakai sekali. ${ignore}`,
    reason: "Kamu menerima email ini karena meminta masuk ke Stadione." } },
  email_change: { subject: "Konfirmasi alamat email baru", c: {
    preheader: "Konfirmasi email baru untuk akun Stadione kamu", heading: "Konfirmasi email baru",
    paragraphs: ["Kamu meminta mengganti email akun Stadione menjadi {{ .NewEmail }}. Ketuk tombol di bawah untuk mengonfirmasi."],
    button: { label: "Konfirmasi email baru", url: "{{ .ConfirmationURL }}" }, note: "Kalau kamu tidak meminta perubahan ini, abaikan email ini dan segera ganti kata sandimu.",
    reason: "Kamu menerima email ini karena ada permintaan ganti email di akun Stadione." } },
  invite: { subject: "Kamu diundang bergabung di Stadione", c: {
    preheader: "Terima undangan dan buat akunmu", heading: "Kamu diundang bergabung",
    paragraphs: ["Seseorang mengundangmu ke Stadione. Ketuk tombol di bawah untuk menerima undangan dan membuat akunmu."],
    button: { label: "Terima undangan", url: "{{ .ConfirmationURL }}" }, note: "Kalau kamu tidak merasa diundang, abaikan saja email ini.",
    reason: "Kamu menerima email ini karena diundang ke Stadione." } },
  reauthentication: { subject: "Kode konfirmasi Stadione", c: {
    preheader: "Masukkan kode ini untuk melanjutkan", heading: "Kode konfirmasimu",
    paragraphs: ["Masukkan kode ini di Stadione untuk melanjutkan."], code: "{{ .Token }}",
    note: "Jangan bagikan kode ini ke siapa pun, termasuk yang mengaku dari Stadione.", reason: "Kamu menerima email ini karena melakukan tindakan yang butuh konfirmasi." } },
}

const subjects = {}
for (const [name, { subject, c }] of Object.entries(T)) {
  // raw: nilai {{ .Variabel }} diteruskan apa adanya ke GoTrue.
  writeFileSync(new URL(`${name}.html`, out), renderEmail({ ...c, raw: true }).html)
  subjects[name] = subject
}
writeFileSync(new URL("subjects.json", out), JSON.stringify(subjects, null, 2) + "\n")
console.log("ok:", Object.keys(T).join(", "))
