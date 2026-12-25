import test from "node:test"
import assert from "node:assert/strict"
import { renderEmail } from "../../src/lib/mail/layout.ts"

test("teks pengguna di-escape, tombol dan logo ada", () => {
  const { html, text } = renderEmail({ heading: "Halo <b>", paragraphs: ["a & b"], button: { label: "Buka", url: "https://stadione.pro/x?a=1&b=2" } })
  assert.ok(!html.includes("<b>"))
  assert.ok(html.includes("a &amp; b") && html.includes("a=1&amp;b=2"))
  assert.ok(html.includes("/email-templates/logo.png") && html.includes('alt="Stadione"'))
  assert.ok(text.includes("Buka: https://stadione.pro/x?a=1&b=2"))
})
test("mode raw meneruskan variabel auth apa adanya", () => {
  const { html } = renderEmail({ heading: "x", button: { label: "Verifikasi", url: "{{ .ConfirmationURL }}" }, code: "{{ .Token }}", raw: true })
  assert.ok(html.includes('href="{{ .ConfirmationURL }}"') && html.includes("{{ .Token }}"))
})
