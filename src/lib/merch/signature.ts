import { createHash, createHmac, timingSafeEqual } from "node:crypto"

/**
 * DOKU SNAP notification signature check over the raw body.
 * `targets` is the list of Request-Target paths accepted for the configured
 * notification endpoint. Signature is computed with the configured secret and
 * compared in constant time; timestamps outside 5 minutes are rejected.
 */
export function validNotice(headers: Headers, raw: string, targets: string | string[]) {
  const client = headers.get("client-id")
  const id = headers.get("request-id")
  const ts = headers.get("request-timestamp")
  const sig = headers.get("signature") || ""
  const key = process.env.DOKU_SECRET_KEY
  const clientId = process.env.DOKU_CLIENT_ID
  if (!client || !clientId || client !== clientId || !key || !id || !ts || !sig) return false
  const parsed = Date.parse(ts)
  if (!Number.isFinite(parsed) || Math.abs(Date.now() - parsed) > 300_000) return false
  const digest = createHash("sha256").update(raw).digest("base64")
  const list = (Array.isArray(targets) ? targets : [targets]).filter(Boolean)
  for (const target of list) {
    const message = [
      "Client-Id:" + client, "Request-Id:" + id, "Request-Timestamp:" + ts,
      "Request-Target:" + target, "Digest:" + digest,
    ].join("\n")
    const expected = Buffer.from("HMACSHA256=" + createHmac("sha256", key).update(message).digest("base64"))
    const received = Buffer.from(sig)
    if (expected.length === received.length && timingSafeEqual(expected, received)) return true
  }
  return false
}

/** Paths accepted for DOKU notification callbacks (configured path + legacy defaults). */
export function notificationTargets(hint?: string) {
  const configured = process.env.DOKU_CALLBACK_PATH
  return [...new Set([hint, configured, "/api/payment/callback", "/payments/notifications"].filter(Boolean) as string[])]
}
