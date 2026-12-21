import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"

export const NO_STORE = { "Cache-Control": "no-store" } as const
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE })
export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  json({ ok: false, error, ...extra }, status)

export const MAX_JSON_BYTES = 24 * 1024

/** Same-origin CSRF guard for authenticated mutations. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin")
  if (!origin) return false
  const allowed = new Set<string>()
  try { allowed.add(new URL(req.url).origin) } catch { /* ignore */ }
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try { allowed.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).origin) } catch { /* ignore */ }
  }
  if (process.env.NODE_ENV === "production") allowed.add("https://stadione.pro")
  else {
    const host = req.headers.get("host")
    if (host) { allowed.add("http://" + host); allowed.add("https://" + host) }
  }
  return allowed.has(origin)
}

export async function readJson(req: Request, max = MAX_JSON_BYTES): Promise<
  { ok: true; value: any } | { ok: false; response: Response }
> {
  const ct = req.headers.get("content-type") || ""
  if (!ct.includes("application/json")) return { ok: false, response: fail(415, "JSON diperlukan") }
  const len = Number(req.headers.get("content-length") || 0)
  if (len > max) return { ok: false, response: fail(413, "Permintaan terlalu besar") }
  let raw: string
  try { raw = await req.text() } catch { return { ok: false, response: fail(400, "Body tidak terbaca") } }
  if (raw.length > max) return { ok: false, response: fail(413, "Permintaan terlalu besar") }
  try {
    const value = JSON.parse(raw)
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, response: fail(400, "JSON objek diperlukan") }
    return { ok: true, value }
  } catch { return { ok: false, response: fail(400, "JSON tidak valid") } }
}

/** Durable sliding-window per-account limiter (DB backed, fails closed inside DB function). */
export async function allowRate(key: string, limit: number, windowSecs: number): Promise<boolean> {
  const db = createAdminClient()
  const { data, error } = await db.rpc("merch_rate_allow", { p_key: key, p_limit: limit, p_window_secs: windowSecs })
  if (error) return false
  return data === true
}

export async function audit(actorId: string | null, role: string, action: string, entity: string, entityId: string, detail: Record<string, unknown> = {}) {
  try {
    const db = createAdminClient()
    await db.rpc("merch_audit_write", {
      p_actor: actorId, p_role: role, p_action: action, p_entity: entity, p_entity_id: entityId, p_detail: detail,
    })
  } catch { /* audit failures never leak details to callers */ }
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/** Stable JSON hash for approval binding (key-sorted). */
export async function sha256Hex(input: string) {
  const { createHash } = await import("node:crypto")
  return createHash("sha256").update(input).digest("hex")
}
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]"
  const obj = value as Record<string, unknown>
  return "{" + Object.keys(obj).sort().map(k => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}"
}
