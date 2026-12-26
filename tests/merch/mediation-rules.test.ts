import test from "node:test"
import assert from "node:assert/strict"
import { mediationSlots, isOfferedSlot, validMeetingUrl } from "../../src/lib/merch/mediation-rules.ts"

test("slot melewati Minggu dan tanggal merah, jam WIB", () => {
  // Jumat 1 Jan 2027 10:00 WIB; besok Sabtu 2 Jan, lalu Minggu 3 Jan dilewati
  const now = new Date("2027-01-01T03:00:00Z")
  const s = mediationSlots(now, new Set(["2027-01-05"]))
  assert.equal(s[0], "2027-01-02T03:00:00.000Z")
  assert.ok(!s.some(x => x.startsWith("2027-01-03")), "Minggu tidak ada")
  assert.ok(!s.some(x => new Date(new Date(x).getTime() + 7 * 3600000).toISOString().startsWith("2027-01-05")), "tanggal merah tidak ada")
  assert.ok(isOfferedSlot(s[1], now))
  assert.ok(!isOfferedSlot("2027-01-02T04:00:00Z", now))
})
test("tautan rapat hanya Meet atau Zoom resmi", () => {
  assert.ok(validMeetingUrl("https://meet.google.com/abc-defg-hij"))
  assert.ok(validMeetingUrl("https://us02web.zoom.us/j/123456789?pwd=x"))
  for (const u of ["http://meet.google.com/abc-defg-hij", "https://meet.google.com.evil.com/abc-defg-hij", "https://evil.com/meet.google.com/abc-defg-hij", "https://a@meet.google.com/abc-defg-hij", "javascript:alert(1)", "https://meet.google.com/x"]) assert.ok(!validMeetingUrl(u), u)
})
