import { playbookGenerateSchema } from "../../../../../../lib/juara/validation.ts"
import { generatePlaybookSummary } from "../../../../../../lib/juara/playbook.ts"
import { createClient } from "../../../../../../lib/supabase/server.ts"
import { authzResponse, requireCapability } from "../../../../../../lib/juara/server/authz.ts"
import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "playbook.create")
  if (!auth.ok) return authzResponse(auth)

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const parsed = playbookGenerateSchema.safeParse(payload)
  if (!parsed.success) {
    return Response.json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 })
  }
  return redactedJson(generatePlaybookSummary(parsed.data), auth.role)
}
