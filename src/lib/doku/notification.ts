import crypto from "node:crypto"

/**
 * DOKU HTTP notification authenticity.
 * Official source: https://developers.doku.com/get-started-with-doku-api/notification/best-practice
 * Components: Client-Id, Request-Id, Request-Timestamp, Request-Target, Digest (SHA256 base64 of raw JSON),
 * signed with HMAC-SHA256 base64 using Secret Key, prefixed `HMACSHA256=`.
 * The components are joined by a REAL newline (U+000A), never a literal `\n` pair.
 */
export const DOKU_CALLBACK_TARGET = "/api/payment/callback"

export interface DokuHeaders {
  clientId: string
  requestId: string
  timestamp: string
  signature: string
}

export interface VerifyOptions {
  secret: string
  target: string
  rawBody: string
  headers: DokuHeaders
  now?: Date
  maxAgeMs?: number
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return crypto.timingSafeEqual(ab, bb)
}

export function extractDokuHeaders(input: Record<string, string | string[] | undefined>): DokuHeaders | null {
  const get = (key: string) => {
    const v = input[key]
    return Array.isArray(v) ? v[0] : v
  }
  const clientId = get("client-id")
  const requestId = get("request-id")
  const timestamp = get("request-timestamp")
  const signature = get("signature")
  if (!clientId || !requestId || !timestamp || !signature) return null
  return { clientId, requestId, timestamp, signature }
}

export function buildDokuStringToSign(
  rawBody: string,
  target: string,
  headers: DokuHeaders
): string {
  const digest = crypto.createHash("sha256").update(rawBody, "utf8").digest("base64")
  return [
    `Client-Id:${headers.clientId}`,
    `Request-Id:${headers.requestId}`,
    `Request-Timestamp:${headers.timestamp}`,
    `Request-Target:${target}`,
    `Digest:${digest}`,
  ].join("\n")
}

export function computeDokuSignature(secret: string, stringToSign: string): string {
  return `HMACSHA256=${crypto.createHmac("sha256", secret).update(stringToSign, "utf8").digest("base64")}`
}

export function verifyDokuNotification(options: VerifyOptions): boolean {
  const { secret, target, rawBody, headers, now = new Date(), maxAgeMs = 5 * 60 * 1000 } = options
  if (!secret) return false

  const ts = Date.parse(headers.timestamp)
  if (!Number.isFinite(ts)) return false
  const delta = Math.abs(now.getTime() - ts)
  if (delta > maxAgeMs) return false

  const expected = computeDokuSignature(secret, buildDokuStringToSign(rawBody, target, headers))
  return safeEqual(expected, headers.signature)
}

/** Invoice numbering must be stable and replay-correlatable. */
export function buildRefundInvoice(referenceId: string): string {
  return `REFUND-${referenceId.slice(0, 8)}`
}
