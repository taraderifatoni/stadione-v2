import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"
import { requireCapability, authzResponse } from "../../../../../../lib/juara/server/authz.ts"

export async function GET() {
  const { createClient } = await import("../../../../../../lib/supabase/server.ts")
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "squad.read")
  if (!auth.ok) return authzResponse(auth)
  const { data, error } = await supabase.from("juara_players")
    .select("id,full_name,date_of_birth,birth_quarter,source_label,source_row,imported_at")
    .eq("club_id", auth.clubId).order("imported_at", { ascending: false }).limit(50)
  if (error) return Response.json({ error: "Gagal membaca daftar pemain tersimpan" }, { status: 500 })
  return redactedJson({ ok: true, players: data ?? [] }, auth.role)
}
