import test from "node:test"
import assert from "node:assert/strict"
import { validateMail } from "../../src/lib/mail/send.ts"

test("surat valid lolos", () => {
  assert.equal(validateMail({ to: "a@b.co", subject: "Halo", text: "isi" }), null)
})
test("penyisipan header ditolak", () => {
  assert.ok(validateMail({ to: "a@b.co\nBcc: x@y.z", subject: "Halo", text: "isi" }))
  assert.ok(validateMail({ to: "a@b.co", subject: "Halo\nBcc: x@y.z", text: "isi" }))
  assert.ok(validateMail({ to: "a@b.co", subject: "Halo", text: "isi", replyTo: "x@y.z\nBcc: q@w.e" }))
})
test("penerima ganda atau berformat nama ditolak", () => {
  assert.ok(validateMail({ to: "a@b.co,c@d.ef", subject: "s", text: "t" }))
  assert.ok(validateMail({ to: "Nama <a@b.co>", subject: "s", text: "t" }))
})
