import test from "node:test"
import assert from "node:assert/strict"
import { loginHref, safeMerchRedirect } from "../../src/lib/merch/login-redirect.ts"

test("path /merch valid di-encode dengan benar", () => {
  assert.equal(loginHref("/merch"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("/merch/studio/abc123"), "/login?redirect=%2Fmerch%2Fstudio%2Fabc123")
  assert.equal(loginHref("/merch/join/tok-99"), "/login?redirect=%2Fmerch%2Fjoin%2Ftok-99")
  assert.equal(loginHref("/merch/store/garuda-fc"), "/login?redirect=%2Fmerch%2Fstore%2Fgaruda-fc")
  assert.equal(loginHref("/merch/orders/ord-1"), "/login?redirect=%2Fmerch%2Forders%2Ford-1")
})

test("path /merch dengan query dipertahankan dan di-encode", () => {
  assert.equal(
    loginHref("/merch/checkout?quoteId=q1&step=pay"),
    "/login?redirect=%2Fmerch%2Fcheckout%3FquoteId%3Dq1%26step%3Dpay",
  )
  assert.equal(
    loginHref("/merch/studio/new?product=Bola&palette=3"),
    "/login?redirect=%2Fmerch%2Fstudio%2Fnew%3Fproduct%3DBola%26palette%3D3",
  )
  assert.equal(loginHref("/merch?palette=2"), "/login?redirect=%2Fmerch%3Fpalette%3D2")
})

test("menolak protocol-relative //, URL luar, dan skema", () => {
  assert.equal(loginHref("//evil.com"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("//evil.com/merch"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("https://x"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("https://evil.com/merch/studio/1"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("http://localhost/merch"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("javascript:alert(1)"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("data:text/html,hi"), "/login?redirect=%2Fmerch")
})

test("menolak path kosong, di luar /merch, traversal, dan backslash", () => {
  assert.equal(loginHref(""), "/login?redirect=%2Fmerch")
  assert.equal(loginHref(null), "/login?redirect=%2Fmerch")
  assert.equal(loginHref(undefined), "/login?redirect=%2Fmerch")
  assert.equal(loginHref(), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("/"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("/booking"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("/merchandise"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("/merch/../admin"), "/login?redirect=%2Fmerch")
  assert.equal(loginHref("/merch\\@evil.com"), "/login?redirect=%2Fmerch")
  assert.equal(safeMerchRedirect("  "), "/merch")
})
