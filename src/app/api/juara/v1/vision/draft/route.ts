import { z } from "zod"
import { createClient } from "../../../../../../lib/supabase/server.ts"
import { authzResponse, requireCapability, requireRequestClubScope } from "../../../../../../lib/juara/server/authz.ts"
import { redactedJson } from "../../../../../../lib/juara/server/redacted-json.ts"
import { getActiveKey } from "../../../../../../lib/juara/keyring.ts"
import { decryptField } from "../../../../../../lib/juara/field-crypto.ts"
import {
  draftForRole,
  mergeFinanceIntoDraft,
  readExistingDraft,
} from "../../../../../../lib/juara/draft-dto.ts"
import { prepareDraftWriteFromEncrypted } from "../../../../../../lib/juara/draft-write.ts"

const putSchema = z.object({ draft: z.unknown(), expectedRevision: z.number().int().nonnegative() })
const TABLE = "juara_clubs"
const COLUMN = "vision_draft_enc"
const FINANCE_COLUMN = "vision_finance_enc"
const SELECT_FIELDS = `${COLUMN}, ${FINANCE_COLUMN}, vision_revision, vision_legacy_migrated`

type Keyring = ReturnType<typeof getActiveKey>
type DbError = { code?: string; message?: string } | null

function isConflict(error: DbError): boolean {
  if (!error) return false
  return error.code === "40001" || /REVISION_CONFLICT/i.test(error.message ?? "")
}
function isLegacy(error: DbError): boolean {
  return !!error && /LEGACY_NOT_MIGRATED/i.test(error.message ?? "")
}
function decrypt(blob: unknown, keyring: NonNullable<Keyring>, clubId: string, column: string): Record<string, unknown> {
  if (typeof blob !== "string" || !blob) return {}
  return readExistingDraft(decryptField(Buffer.from(blob.slice(2), "hex"), keyring.key, clubId, TABLE, column, clubId))
}

export async function GET() {
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "playbook.edit")
  if (!auth.ok) return authzResponse(auth)

  const keyring = getActiveKey()
  if (!keyring) return Response.json({ error: "Kunci enkripsi belum terpasang" }, { status: 503 })

  const { data, error } = await supabase.from(TABLE).select(SELECT_FIELDS).eq("id", auth.clubId).maybeSingle()
  if (error) return Response.json({ error: "Gagal membaca draf" }, { status: 500 })

  const raw = typeof data?.[COLUMN] === "string" ? data[COLUMN] as string : null
  if (!raw) {
    return redactedJson({ ok: true, draft: null, revision: data?.vision_revision ?? 0, legacyMigrated: data?.vision_legacy_migrated ?? false }, auth.role)
  }

  try {
    const publicDraft = decrypt(raw, keyring, auth.clubId, COLUMN)
    const finance = decrypt(data?.[FINANCE_COLUMN], keyring, auth.clubId, FINANCE_COLUMN)
    const legacyEquity = (publicDraft.guardrails as Record<string, unknown> | undefined)?.equity
    const merged = mergeFinanceIntoDraft(publicDraft, Object.keys(finance).length ? finance : null, auth.role, legacyEquity)
    return redactedJson({
      ok: true,
      draft: draftForRole(merged, auth.role),
      revision: data?.vision_revision ?? 0,
      legacyMigrated: data?.vision_legacy_migrated ?? false,
    }, auth.role)
  } catch {
    return Response.json({ error: "Draf tidak dapat dibaca" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const supabase = await createClient()
  const auth = await requireCapability(supabase, "playbook.edit")
  if (!auth.ok) return authzResponse(auth)

  const keyring = getActiveKey()
  if (!keyring) return Response.json({ error: "Kunci enkripsi belum terpasang" }, { status: 503 })

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const scopeDenied = requireRequestClubScope(payload, auth.clubId)
  if (scopeDenied) return authzResponse(scopeDenied)

  const parsed = putSchema.safeParse(payload)
  if (!parsed.success || typeof parsed.data.draft !== "object" || parsed.data.draft === null || Array.isArray(parsed.data.draft)) {
    return Response.json({ error: "expectedRevision wajib dan draft harus objek" }, { status: 400 })
  }

  const { data: existingRow, error: existingError } = await supabase.from(TABLE).select(SELECT_FIELDS).eq("id", auth.clubId).maybeSingle()
  if (existingError) return Response.json({ error: "Gagal memverifikasi draf lama" }, { status: 500 })

  let publicHex: string
  let financeHex: string | null
  try {
    const prepared = prepareDraftWriteFromEncrypted({
      incoming: parsed.data.draft as Record<string, unknown>,
      existingPublicHex: typeof existingRow?.[COLUMN] === "string" ? existingRow[COLUMN] as string : null,
      existingFinanceHex: typeof existingRow?.[FINANCE_COLUMN] === "string" ? existingRow[FINANCE_COLUMN] as string : null,
      role: auth.role,
      clubId: auth.clubId,
      keyring,
    })
    publicHex = prepared.publicHex
    financeHex = prepared.financeHex
  } catch {
    return Response.json({ error: "Draf lama tidak dapat dibaca" }, { status: 500 })
  }
  if (publicHex.length > 40_000) return Response.json({ error: "Draf terlalu besar" }, { status: 413 })

  // Satu transaksi atomik di database. Tidak ada fallback raw UPDATE.
  const rpc = await supabase.rpc("juara_set_vision_draft", {
    p_club_id: auth.clubId,
    p_blob: publicHex,
    p_finance_blob: financeHex,
    p_expected_revision: parsed.data.expectedRevision,
  })

  if (rpc.error && isConflict(rpc.error)) {
    return Response.json(
      { error: "Draf berubah di sesi lain", code: "VERSION_CONFLICT", revision: existingRow?.vision_revision ?? null },
      { status: 409 }
    )
  }
  if (rpc.error && isLegacy(rpc.error)) {
    return Response.json({ error: "Migrasi draf lama belum selesai; Owner/CEO harus menyimpan sekali", code: "LEGACY_NOT_MIGRATED" }, { status: 409 })
  }
  if (rpc.error) return Response.json({ error: "Gagal menyimpan draf" }, { status: 500 })

  return redactedJson({ ok: true, revision: rpc.data as number }, auth.role)
}
