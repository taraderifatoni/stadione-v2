import test from "node:test"
import assert from "node:assert/strict"
import { inviteSchema } from "../../src/lib/juara/invite.ts"

test("invite: payload valid lolos validasi", () => {
  const parsed = inviteSchema.safeParse({ email: "a@b.com", role: "OWNER", clubId: "c1" })
  assert.equal(parsed.success, true)
})

test("invite: role invalid ditolak", () => {
  const parsed = inviteSchema.safeParse({ email: "a@b.com", role: "SUPERADMIN", clubId: "c1" })
  assert.equal(parsed.success, false)
})

test("invite: email invalid ditolak", () => {
  const parsed = inviteSchema.safeParse({ email: "bukan-email", role: "CEO", clubId: "c1" })
  assert.equal(parsed.success, false)
})

import { canGrantRole } from "../../src/lib/juara/invite.ts"

test("invite: clubId opsional, email dinormalkan", () => {
  const parsed = inviteSchema.safeParse({ email: " A@B.com ", role: "CEO" })
  assert.equal(parsed.success, true)
  if (parsed.success) assert.equal(parsed.data.email, "a@b.com")
})

test("invite: hanya Pemilik boleh menambah Pemilik", () => {
  assert.equal(canGrantRole("OWNER", "OWNER"), true)
  assert.equal(canGrantRole("CEO", "OWNER"), false)
  assert.equal(canGrantRole("CEO", "HEAD_COACH"), true)
  assert.equal(canGrantRole("HEAD_COACH", "CLUB_SECRETARY"), false)
})
