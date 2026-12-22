import { createHash, timingSafeEqual } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { fetchSourceText, saveTextArticle } from "@/lib/cms/text-articles"
import { calculationIssues, textArticleHtml, textArticleIssues, type Calculation, type TextArticle, type TextGenre, type TextSource } from "@/lib/cms/text-article-policy"

export const runtime = "nodejs"
export const maxDuration = 120

/**
 * Draft-only intake for articles written by a scheduled Claude routine.
 * Auth: CMS_DRAFT_TOKEN (its own secret, not the worker secret). It can only create DRAFT rows;
 * it cannot publish, edit or delete. The server re-fetches every source itself and runs the same
 * rules as the automatic path, so the routine cannot invent source text.
 */
export async function POST(request: NextRequest) {
  const expected = process.env.CMS_DRAFT_TOKEN || ""
  const actual = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")
  if (!expected || Buffer.byteLength(expected) !== Buffer.byteLength(actual) || !timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const input = await request.json().catch(() => null) as { genre?: string; article?: TextArticle; sources?: { id: string; url: string; title?: string }[]; fact_check?: { derived?: { claim?: string; basis?: string }[] }; calculations?: Calculation[]; dry_run?: boolean; publish_at?: string } | null
  const genre: TextGenre = input?.genre === "NEWS" ? "NEWS" : "DEEP"
  const article = input?.article
  const given = Array.isArray(input?.sources) ? input!.sources!.slice(0, 12) : []
  if (!article || !given.length) return NextResponse.json({ error: "article dan sources wajib" }, { status: 400 })

  // Optional timed release. Off unless the owner sets CMS_TEXT_SCHEDULE=on; the row still needs the worker to flip it live.
  let publishAt: string | undefined
  if (input?.publish_at) {
    const at = new Date(input.publish_at)
    if (process.env.CMS_TEXT_SCHEDULE !== "on") return NextResponse.json({ error: "Jadwal tayang belum diaktifkan (CMS_TEXT_SCHEDULE)." }, { status: 403 })
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() - 60_000 || at.getTime() > Date.now() + 40 * 86400000) return NextResponse.json({ error: "publish_at tidak valid (harus tanggal ISO, maksimal 40 hari ke depan)." }, { status: 400 })
    publishAt = at.toISOString()
  }

  const admin = createAdminClient()
  const perDay = Number(process.env.CMS_DRAFT_PER_DAY || 3)
  const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0)
  const { count } = await admin.from("stadione_content_items").select("id", { count: "exact", head: true }).eq("kind", "ARTICLE").contains("editorial_meta", { origin: "TEXT_ARTICLE_V1", text_article_mode: "draft" }).gte("created_at", startOfDay.toISOString())
  if (!input?.dry_run && (count || 0) >= perDay) return NextResponse.json({ error: "Batas draf harian tercapai", limit: perDay }, { status: 429 })

  const fetched: TextSource[] = []
  const unreadable: string[] = []
  for (const s of given) {
    const got = typeof s.id === "string" && typeof s.url === "string" ? await fetchSourceText(s.url, s.id) : null
    if (got) fetched.push({ ...got, title: s.title || got.title })
    else unreadable.push(String(s.url))
  }
  const calcs = Array.isArray(input?.calculations) ? input!.calculations! : []
  const issues = textArticleIssues(article, fetched, genre, calcs)
  if (genre === "DEEP") issues.push(...calculationIssues(calcs, article, fetched))
  const derived = (input?.fact_check?.derived || []).filter((d) => d?.claim && d?.basis)
  if (genre === "DEEP" && derived.length < 3) issues.push("Lampirkan fact_check.derived: minimal 3 klaim turunan (hitungan, urutan, selisih, peringkat) beserta dasar hitungnya dari sumber.")
  if (unreadable.length) issues.push(`Sumber tidak bisa dibaca/diizinkan: ${unreadable.join(", ")}`)
  if (issues.length) return NextResponse.json({ saved: false, issues }, { status: 422 })

  const key = createHash("sha256").update(article.title + fetched.map((s) => s.url).join("|")).digest("hex")
  const { data: dup } = await admin.from("stadione_content_items").select("id").eq("kind", "ARTICLE").contains("editorial_meta", { text_article_key: key }).limit(1)
  if (dup?.length) return NextResponse.json({ saved: false, issues: ["Draf yang sama sudah ada."], id: dup[0].id }, { status: 409 })
  if (input?.dry_run) return NextResponse.json({ saved: false, dry_run: true, issues: [], html: textArticleHtml(article, fetched, { showSources: genre !== "DEEP" }) })
  const id = await saveTextArticle(admin, { article, sources: fetched, html: textArticleHtml(article, fetched, { showSources: genre !== "DEEP" }), mode: "draft", key, genre, factCheck: derived, calculations: calcs, publishAt })
  return NextResponse.json({ saved: true, id, status: publishAt ? "SCHEDULED" : "DRAFT", publish_at: publishAt || null })
}
