import test from "node:test"
import assert from "node:assert/strict"
import { canAccess, type CsActor, type CsConversation } from "../../src/lib/cs/access.ts"
import { matchQuickAnswers } from "../../src/lib/cs/quick-answers.ts"
import { CS_TOPICS } from "../../src/lib/cs/topics.ts"

const none: CsActor = { userId: "u0", platformAdmin: false, merchAdmin: false, venueIds: [], vendorIds: [] }
const conv = (o: Partial<CsConversation>) => ({ requester_id: "cust", scope: "venue", venue_id: "v1", vendor_id: null, ...o }) as CsConversation

test("pelanggan hanya melihat percakapannya sendiri", () => {
  assert.equal(canAccess({ ...none, userId: "cust" }, conv({})), "customer")
  assert.equal(canAccess(none, conv({})), null)
})
test("mitra venue hanya melihat venue miliknya", () => {
  assert.equal(canAccess({ ...none, venueIds: ["v1"] }, conv({})), "staff")
  assert.equal(canAccess({ ...none, venueIds: ["v2"] }, conv({})), null)
  assert.equal(canAccess({ ...none, venueIds: ["v1"] }, conv({ scope: "merch", venue_id: null, vendor_id: "m1" })), null)
})
test("vendor merch hanya melihat pesanannya; admin merch tidak melihat venue", () => {
  const m = conv({ scope: "merch", venue_id: null, vendor_id: "m1" })
  assert.equal(canAccess({ ...none, vendorIds: ["m1"] }, m), "staff")
  assert.equal(canAccess({ ...none, vendorIds: ["m2"] }, m), null)
  assert.equal(canAccess({ ...none, merchAdmin: true }, m), "staff")
  assert.equal(canAccess({ ...none, merchAdmin: true }, conv({})), null)
})
test("admin platform melihat semua", () => {
  assert.equal(canAccess({ ...none, platformAdmin: true }, conv({})), "staff")
})
test("jawaban cepat cocok dengan kata kunci dan kosong bila tidak ada", () => {
  assert.equal(matchQuickAnswers("saya lupa sandi")[0]?.id, "akun-lupa")
  assert.equal(matchQuickAnswers("zzz").length, 0)
})
test("topik bermasalah yang butuh pesanan punya target balasan cepat dan teks tanpa istilah internal", () => {
  for (const t of CS_TOPICS) assert.ok(!/doku/i.test(t.label))
  assert.ok(CS_TOPICS.filter((t) => t.problem && t.ref).every((t) => t.replyHours <= 8))
})
