import { createHash } from "node:crypto"

export const W05_IMPORT_SCHEMA = "w05-import-v1"

export interface CommitInput {
  idempotencyKey: string
  seasonId: string
  rows: Array<Record<string, unknown>>
}

/**
 * Stable, order-independent REQUEST fingerprint. Mutable roster keys are NOT part of the replay identity.
 * NOTE: this JS hash is not byte-identical to the SQL ledger hash; the SQL RPC computes and persists
 * its own canonical hash and the client value is informational only. Never equate the two in receipts.
 */
export function canonicalImportPayload(input: CommitInput) {
  const rows = input.rows
    .map((r) => Object.keys(r).sort().reduce<Record<string, unknown>>((acc, k) => { acc[k] = r[k]; return acc }, {}))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  return { schema: W05_IMPORT_SCHEMA, seasonId: input.seasonId, rows }
}

export function payloadSha256(input: CommitInput) {
  return createHash("sha256").update(JSON.stringify(canonicalImportPayload(input))).digest("hex")
}
