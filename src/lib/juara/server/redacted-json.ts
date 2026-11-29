// P0-04 — response helper: semua JSON response JUARA melewati redactForRole.
// Field sensitif tidak boleh dikirim ke role yang tidak berhak, termasuk di
// objek bersarang/array. Tidak menggantikan kebijakan server/RLS.
import { redactForRole } from "../capabilities.ts"
import type { JuaraRole } from "../rbac.ts"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function redactResponse<T>(body: T, role: JuaraRole): T | Record<string, unknown> {
  if (Array.isArray(body)) {
    return body.map((item) => redactResponse(item, role)) as unknown as T
  }
  if (!isRecord(body)) return body
  const safe = redactForRole(body as Record<string, unknown>, role) as Record<string, unknown>
  for (const [key, value] of Object.entries(safe)) {
    safe[key] = redactResponse(value, role)
  }
  return safe
}

export function redactedJson(body: unknown, role: JuaraRole, init?: ResponseInit): Response {
  return Response.json(redactResponse(body, role) as object, init)
}
