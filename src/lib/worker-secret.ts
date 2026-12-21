import { timingSafeEqual } from "node:crypto"

/**
 * Shared-secret check for scheduled/worker endpoints (/api/cron/*).
 * Accepts `Authorization: Bearer <secret>`; the secret is CRON_SECRET, falling
 * back to CMS_WORKER_SECRET so the VPS timers can reuse the secret they already have.
 * Fails closed when no secret is configured.
 */
export function isWorkerAuthorized(authorization: string | null, env: NodeJS.ProcessEnv = process.env): boolean {
  const expected = env.CRON_SECRET || env.CMS_WORKER_SECRET
  if (!expected) return false
  const actual = (authorization ?? "").replace(/^Bearer\s+/i, "")
  const a = Buffer.from(actual)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
