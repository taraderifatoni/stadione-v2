// P0-02 — builder payload untuk audit atomik JUARA v0.2.1.
// TIDAK menjalankan migrasi/DB. Hanya membangun argument RPC yang akan dipanggil
// oleh route/JUARA dev lane setelah M-17 di-apply di staging (bukan produksi).
import { createHash } from "node:crypto"

export const AUDITED_RPC = {
  playbookInsert: "juara_insert_playbook_audited",
  visionDraft: "juara_set_vision_draft_audited",
} as const

const ACTIONS = new Set([
  "playbook.insert",
  "vision.draft.write",
  "vision.approve",
  "delegation.revoke",
  "delegation.expire",
  "export.standard",
  "invoice.approve",
  "payroll.approve",
])

const TARGET_TABLES = new Set([
  "juara_playbooks",
  "juara_clubs",
  "juara_club_members",
  "juara_audit_logs",
])

const SENSITIVE_IN_ACTION = /salary|gaji|equity|contract_value|password|token|secret/i

export interface AuditIdentity {
  userId: string
  clubId: string
}

export interface AuditEvent {
  action: string
  targetTable: string
  targetId: string
  revision?: number
  actorUserId?: string
  clubId?: string
}

export interface AuditParamError extends Error {
  code: "AUDIT_ACTION_INVALID" | "AUDIT_TARGET_INVALID" | "AUDIT_ACTOR_MISMATCH" | "AUDIT_CLUB_MISMATCH"
}

function fail(code: AuditParamError["code"], message: string): never {
  const err = new Error(message) as AuditParamError
  err.code = code
  throw err
}

export function idemKeyFor(event: AuditEvent, identity: AuditIdentity): string {
  const raw = [
    identity.clubId,
    identity.userId,
    event.action,
    event.targetTable,
    event.targetId,
    String(event.revision ?? ""),
  ].join("|")
  return createHash("sha256").update(raw).digest("hex")
}

/** Deterministic UUID (version 5 layout) from an idempotency key. */
export function auditIdFromIdemKey(idemKey: string): string {
  const hex = createHash("sha256").update(idemKey).digest("hex").slice(0, 32)
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-")
}

export function buildAuditParams(
  base: Record<string, unknown>,
  identity: AuditIdentity,
  event: AuditEvent
): Record<string, unknown> {
  if (!ACTIONS.has(event.action) || SENSITIVE_IN_ACTION.test(event.action)) {
    fail("AUDIT_ACTION_INVALID", `Aksi audit tidak dikenal atau sensitif: ${event.action}`)
  }
  if (!TARGET_TABLES.has(event.targetTable)) {
    fail("AUDIT_TARGET_INVALID", `Target table audit tidak dikenal: ${event.targetTable}`)
  }
  if (event.actorUserId && event.actorUserId !== identity.userId) {
    fail("AUDIT_ACTOR_MISMATCH", "Actor pada event tidak sama dengan identity sesi")
  }
  if (event.clubId && event.clubId !== identity.clubId) {
    fail("AUDIT_CLUB_MISMATCH", "Club pada event tidak sama dengan klub sesi")
  }

  const idemKey = idemKeyFor(event, identity)
  return {
    ...base,
    p_audit_id: auditIdFromIdemKey(idemKey),
    p_actor_user_id: identity.userId,
    p_action: event.action,
    p_target_table: event.targetTable,
    p_target_id: event.targetId,
    p_idem_key: idemKey,
  }
}

export function isMissingAuditedRpc(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  const msg = error.message ?? ""
  return error.code === "PGRST202" || /could not find the function/i.test(msg)
}
