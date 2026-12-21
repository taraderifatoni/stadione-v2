import { createAdminClient } from "@/lib/supabase/admin"
import { fail, json } from "@/lib/merch/http"
import { PRODUCTS } from "@/lib/merch/catalog"
import { isUuid } from "@/lib/merch/http"

export const runtime = "nodejs"

/**
 * Returns an approved vendor UV mesh if one exists. The v1.0 package ships no real
 * vendor meshes, so this honestly answers 404 and the studio falls back to the 2D SVG
 * turntable preview labelled as such.
 */
export async function GET(req: Request) {
  const u = new URL(req.url)
  const vendorId = u.searchParams.get("vendorId") || ""
  const product = u.searchParams.get("product") || ""
  const templateRaw = Number(u.searchParams.get("template") ?? 0)
  if (!isUuid(vendorId) || !(PRODUCTS as readonly string[]).includes(product) ||
      !Number.isInteger(templateRaw) || templateRaw < 0 || templateRaw > 29) {
    return fail(400, "Parameter mesh tidak valid")
  }
  const db = createAdminClient()
  const { data } = await db.from("merch_vendor_meshes")
    .select("id,vendor_id,category,template,uv_version,mesh,approved,updated_at")
    .eq("vendor_id", vendorId).eq("category", product).eq("template", templateRaw)
    .eq("approved", true).order("updated_at", { ascending: false }).limit(1).maybeSingle()
  if (!data) {
    return json({ ok: false, error: "Mesh UV vendor yang disetujui belum tersedia", fallback: "svg-2d" }, 404)
  }
  return json({ ok: true, mesh: data })
}
