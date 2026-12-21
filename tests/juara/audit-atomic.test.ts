// P0-02 — test negatif builder audit atomik.
// Tidak ada DB/provider/deploy. Menguji payload RPC dan penolakan input asing.
import test from "node:test"
import assert from "node:assert/strict"
import {
  AUDITED_RPC,
  auditIdFromIdemKey,
  buildAuditParams,
  idemKeyFor,
  isMissingAuditedRpc,
} from "../../src/lib/juara/audit-write.ts"

const identity = { userId: "user-9", clubId: "club-9" }
const event = {
  action: "playbook.insert",
  targetTable: "juara_playbooks",
  targetId: "11111111-1111-4111-8111-111111111111",
  revision: 1,
}

test("NEG P0-02: actor asing ditolak AUDIT_ACTOR_MISMATCH", () => {
  assert.throws(
    () => buildAuditParams({ p_id: "x" }, identity, { ...event, actorUserId: "user-other" }),
    (err: unknown) => (err as { code?: string }).code === "AUDIT_ACTOR_MISMATCH"
  )
})

test("NEG P0-02: club asing ditolak AUDIT_CLUB_MISMATCH", () => {
  assert.throws(
    () => buildAuditParams({ p_id: "x" }, identity, { ...event, clubId: "club-other" }),
    (err: unknown) => (err as { code?: string }).code === "AUDIT_CLUB_MISMATCH"
  )
})

test("NEG P0-02: aksi tidak dikenal / sensitif ditolak", () => {
  assert.throws(
    () => buildAuditParams({}, identity, { ...event, action: "salary.export" }),
    (err: unknown) => (err as { code?: string }).code === "AUDIT_ACTION_INVALID"
  )
  assert.throws(
    () => buildAuditParams({}, identity, { ...event, action: "unknown.action" }),
    (err: unknown) => (err as { code?: string }).code === "AUDIT_ACTION_INVALID"
  )
})

test("NEG P0-02: target table asing ditolak", () => {
  assert.throws(
    () => buildAuditParams({}, identity, { ...event, targetTable: "secret_table" }),
    (err: unknown) => (err as { code?: string }).code === "AUDIT_TARGET_INVALID"
  )
})

test("POS P0-02: payload audit memakai actor/club dari sesi, bukan event", () => {
  const params = buildAuditParams({ p_id: "pb-1", p_club_id: "club-9" }, identity, event)
  assert.equal(params.p_id, "pb-1")
  assert.equal(params.p_club_id, "club-9")
  assert.equal(params.p_actor_user_id, identity.userId)
  assert.equal(params.p_action, event.action)
  assert.equal(params.p_target_table, event.targetTable)
  assert.equal(params.p_target_id, event.targetId)
  assert.equal(typeof params.p_idem_key, "string")
  assert.equal(typeof params.p_audit_id, "string")
})

test("POS P0-02: idem key & audit id deterministik untuk input sama", () => {
  const a = idemKeyFor(event, identity)
  const b = idemKeyFor({ ...event }, { ...identity })
  assert.equal(a, b)
  assert.equal(auditIdFromIdemKey(a), auditIdFromIdemKey(b))
  assert.match(auditIdFromIdemKey(a), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test("POS P0-02: RPC terdeteksi missing hanya untuk PGRST202 / function not found", () => {
  assert.equal(isMissingAuditedRpc(null), false)
  assert.equal(isMissingAuditedRpc({ code: "PGRST202" }), true)
  assert.equal(isMissingAuditedRpc({ message: "could not find the function juara_x" }), true)
  assert.equal(isMissingAuditedRpc({ code: "P0001", message: "REVISION_CONFLICT" }), false)
})

test("POS P0-02: nama RPC audited sesuai kontrak M-17", () => {
  assert.equal(AUDITED_RPC.playbookInsert, "juara_insert_playbook_audited")
  assert.equal(AUDITED_RPC.visionDraft, "juara_set_vision_draft_audited")
})
