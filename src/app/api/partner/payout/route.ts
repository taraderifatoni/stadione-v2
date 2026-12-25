import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSessionUser, isPlatformAdmin } from "@/lib/require-platform-admin"
import { BANKS, maskAccountNumber, parseAccountNumber } from "@/lib/partner/banks"
import { decryptAccountNumber, encryptAccountNumber, payoutKeyConfigured } from "@/lib/partner/crypto"

export const runtime = "nodejs"

type Kind = "venue" | "vendor"
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v)

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin")
  if (!origin) return false
  try {
    const o = new URL(origin)
    return o.host === req.headers.get("host") || o.origin === (process.env.NEXT_PUBLIC_SITE_URL || "")
  } catch { return false }
}

/** Hanya pemilik mitra dan admin platform. Manajer dan staf tidak boleh melihat atau mengubah rekening. */
async function allowed(userId: string, kind: Kind, refId: string) {
  if (await isPlatformAdmin(userId)) return true
  const db = createAdminClient()
  if (kind === "venue") {
    const { data } = await db.from("venue_roles").select("role").eq("user_id", userId).eq("venue_id", refId).eq("role", "owner").limit(1)
    return !!data?.length
  }
  const { data } = await db.from("merch_vendors").select("id").eq("id", refId).eq("owner_id", userId).limit(1)
  return !!data?.length
}

async function read(kind: Kind, refId: string) {
  const { data } = await createAdminClient().from("partner_payout_accounts")
    .select("bank_code, bank_name, account_number, account_holder, updated_at").eq("kind", kind).eq("ref_id", refId).maybeSingle()
  if (!data) return null
  return { bank_code: data.bank_code, bank_name: data.bank_name, masked: maskAccountNumber(decryptAccountNumber(data.account_number)), holder: data.account_holder, updated_at: data.updated_at }
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const kind = q.get("kind") as Kind, refId = q.get("refId")
  if (!["venue", "vendor"].includes(kind) || !isUuid(refId)) return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 })
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  if (!(await allowed(user.id, kind, refId))) return NextResponse.json({ error: "Hanya pemilik mitra yang bisa melihat rekening" }, { status: 403 })
  return NextResponse.json({ account: await read(kind, refId) })
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origin tidak diizinkan" }, { status: 403 })
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu" }, { status: 401 })
  const b = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!b || !["venue", "vendor"].includes(String(b.kind)) || !isUuid(b.refId)) return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 })
  const kind = b.kind as Kind, refId = b.refId
  if (!(await allowed(user.id, kind, refId))) return NextResponse.json({ error: "Hanya pemilik mitra yang bisa mengubah rekening" }, { status: 403 })

  const bankCode = String(b.bank || "")
  const number = parseAccountNumber(b.number)
  const holder = String(b.holder || "").trim().replace(/\s+/g, " ")
  if (!BANKS[bankCode]) return NextResponse.json({ error: "Pilih bank dari daftar" }, { status: 400 })
  if (!number) return NextResponse.json({ error: "Nomor rekening harus 6 sampai 20 angka" }, { status: 400 })
  if (holder.length < 2 || holder.length > 80) return NextResponse.json({ error: "Isi nama pemilik rekening sesuai buku tabungan" }, { status: 400 })

  if (!payoutKeyConfigured()) return NextResponse.json({ error: "Penyimpanan rekening belum siap. Hubungi tim Stadione." }, { status: 503 })
  const db = createAdminClient()
  const before = await read(kind, refId)
  const { error } = await db.from("partner_payout_accounts").upsert({
    kind, ref_id: refId, bank_code: bankCode, bank_name: BANKS[bankCode], account_number: encryptAccountNumber(number),
    account_holder: holder, updated_by: user.id, updated_at: new Date().toISOString(),
  }, { onConflict: "kind,ref_id" })
  if (error) return NextResponse.json({ error: "Gagal menyimpan rekening" }, { status: 500 })

  const masked = maskAccountNumber(number)
  await db.from("partner_payout_audit").insert({
    kind, ref_id: refId, actor_id: user.id, action: before ? "update" : "create",
    detail: { bank: BANKS[bankCode], masked, holder, previous: before ? { bank: before.bank_name, masked: before.masked } : null },
  })
  // Vendor Merch sudah punya kolom teks yang disamarkan; isi supaya tampilan lama ikut benar.
  if (kind === "vendor") await db.from("merch_vendors").update({ payout_bank_masked: `${BANKS[bankCode]} ${masked}` }).eq("id", refId)
  return NextResponse.json({ ok: true, account: await read(kind, refId) })
}
