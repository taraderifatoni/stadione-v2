import crypto from "node:crypto"
import { DOKU_CALLBACK_TARGET, extractDokuHeaders, verifyDokuNotification } from "@/lib/doku/notification"
import { supabasePaymentDb, type PaymentDb } from "@/lib/payment/adapter"

/**
 * DOKU HTTP notification. HMAC verified first; all state work happens inside the
 * atomic SECURITY DEFINER RPC (migration 20260730000012). Official spec:
 * https://developers.doku.com/get-started-with-doku-api/notification/best-practice
 */

export interface CallbackDeps {
  db: PaymentDb
  secret: string
  target: string
  now?: Date
}

export function makeCallbackPOST(deps: CallbackDeps) {
  return async function POST(request: Request) {
    const rawBody = await request.text()
    const headers = extractDokuHeaders(Object.fromEntries(request.headers.entries()))
    if (!headers || !verifyDokuNotification({
      secret: deps.secret, target: deps.target, rawBody, headers, now: deps.now,
    })) {
      return Response.json({ error: "Invalid notification signature" }, { status: 401 })
    }

    let payload: any
    try { payload = JSON.parse(rawBody) } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 })
    }
    const invoice = payload?.order?.invoice_number
    if (!invoice) return Response.json({ error: "Missing invoice" }, { status: 400 })

    const amount = payload?.transaction?.total_amount ?? payload?.order?.amount
    if (amount === undefined) return Response.json({ error: "Missing amount" }, { status: 400 })

    const result = await deps.db.processNotification({
      p_request_id: headers.requestId,
      p_invoice: invoice,
      p_payload: payload,
      p_payload_hash: crypto.createHash("sha256").update(rawBody).digest("hex"),
      p_amount: Number(amount),
      p_currency: String(payload?.transaction?.currency || "IDR"),
      p_venue_id: payload?.venue?.id || null,
      p_reference_type: payload?.order?.reference_type || null,
      p_reference_id: payload?.order?.reference_id || null,
    })

    if (result.error) {
      // DB outage is retryable — never acknowledge as success.
      return Response.json({ error: "Notification processing failed" }, { status: 500 })
    }
    const out = result.data || {}
    if (out.ok === false) {
      return Response.json({ error: out.reason || "retry", retry: !!out.retry }, { status: out.retry ? 503 : 422 })
    }
    return Response.json({
      success: true, invoice, ignored: !!out.ignored, duplicate: !!out.duplicate, status: out.status || null,
    })
  }
}

let _post: ((request: Request) => Promise<Response>) | null = null
export async function POST(request: Request) {
  if (!_post) _post = makeCallbackPOST({
    db: supabasePaymentDb(),
    secret: process.env.DOKU_SECRET_KEY || "",
    target: process.env.DOKU_NOTIFICATION_PATH || DOKU_CALLBACK_TARGET,
  })
  return _post(request)
}
