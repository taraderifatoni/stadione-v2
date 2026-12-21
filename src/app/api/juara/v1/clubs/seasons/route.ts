import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"
import { requireCapability } from "../../../../../../lib/juara/server/authz.ts"
import { authzResponse } from "../../../../../../lib/juara/server/authz.ts"

export async function GET() {
  const { createClient } = await import("../../../../../../lib/supabase/server.ts")
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "squad.read")
  if (!auth.ok) return authzResponse(auth)
  const { data, error } = await supabase.from("juara_seasons")
    .select("id,label,start_date,end_date").eq("club_id", auth.clubId).order("label")
  if (error) return Response.json({ error: "Gagal membaca musim klub" }, { status: 500 })
  return redactedJson({ ok: true, seasons: data ?? [] }, auth.role)
}
