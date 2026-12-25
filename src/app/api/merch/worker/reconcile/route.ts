import { createAdminClient } from "@/lib/supabase/admin"
import { allowRate, audit, fail, json } from "@/lib/merch/http"
import { sessionContext } from "@/lib/merch/roles"
import { reconcile } from "@/lib/merch/payments"
import { sweepDecisions } from "@/lib/merch/partner-flow"

export const runtime = "nodejs"

async function authorized(req: Request) {
  const secret = process.env.MERCH_WORKER_SECRET || ""
  const header = req.headers.get("x-merch-worker-secret") || ""
  if (secret && header && header === secret) return { actor: "worker", admin: false }
  const ctx = await sessionContext()
  if (ctx?.isAdmin) return { actor: ctx.user.id, admin: true }
  return null
}

/**
 * Background reconciler. Never releases ambiguous payments; asks DOKU for the
 * authoritative status per invoice and applies it exactly once through reconcile().
 */
export async function POST(req: Request) {
  const auth = await authorized(req)
  if (!auth) return fail(401, "Tidak berwenang")
  if (!(await allowRate(`worker:${auth.actor}`, 20, 60))) return fail(429, "Terlalu sering")
  const db = createAdminClient()
  let expired = 0
  const { data: exp } = await db.rpc("merch_expire_stale", {})
  if (typeof exp === "number") expired = exp

  const decisions = await sweepDecisions().catch(() => ({ expired: 0, suggested: 0, stuck: 0 }))

  const { data: claimed } = await db.rpc("merch_events_claim", { p_limit: 25 })
  const queue = Array.isArray(claimed) ? claimed : claimed ? [claimed] : []
  const invoices = new Set<string>()
  for (const row of queue) if (row?.invoice) invoices.add(String(row.invoice))

  const now = new Date().toISOString()
  const { data: pending } = await db.from("merch_reconcile_queue").select("invoice,attempts,next_attempt_at,status")
    .eq("status", "open").lte("next_attempt_at", now).limit(25)
  for (const row of pending || []) invoices.add(String((row as any).invoice))

  let settled = 0, deferred = 0
  for (const invoice of invoices) {
    try {
      const res = await reconcile(invoice)
      if (res.ok) settled++
      else {
        deferred++
        await db.rpc("merch_reconcile_schedule", { p_invoice: invoice, p_error: `worker status ${res.status}` })
      }
    } catch {
      deferred++
    }
  }
  await audit(null, "system", "worker_reconcile", "merch_reconcile_queue", "", {
    expired, decisions, claimed: queue.length, invoices: invoices.size, settled, deferred,
  })
  return json({ ok: true, expired, decisions, event_count: queue.length, invoices: invoices.size, settled, deferred })
}
