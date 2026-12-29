import { NextResponse } from "next/server"
import { requireWorkerSecret } from "@/lib/worker-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { reconcilePayment, type PendingPayment } from "@/lib/payment/reconcile"
import { checkDokuStatus } from "@/lib/doku/client"

/**
 * GET /api/cron/payment-reconcile (worker secret). Every few minutes: pending payments from the last 3 hours
 * (older ones are past DOKU's 60 minute window) are checked against DOKU. Covers a missing/failed webhook.
 */
export async function GET(request: Request) {
  const denied = requireWorkerSecret(request)
  if (denied) return denied

  const admin = createAdminClient()
  const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString()
  const { data: rows } = await admin.from("payment_records")
    .select("id, user_id, venue_id, reference_type, reference_id, amount, status, doku_invoice_id")
    .eq("status", "pending").not("doku_invoice_id", "is", null)
    .in("reference_type", ["booking", "membership", "enrollment"])
    .gte("created_at", since).order("created_at").limit(50)

  const summary: Record<string, number> = {}
  for (const row of (rows || []) as PendingPayment[]) {
    const result = await reconcilePayment(admin, row, checkDokuStatus)
    summary[result] = (summary[result] || 0) + 1
  }
  return NextResponse.json({ checked: rows?.length || 0, ...summary })
}
