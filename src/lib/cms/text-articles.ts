import "server-only"
import { createHash, randomUUID } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"
import { sourceBytes } from "./engine-media"
import { NO_AI_PUBLISHERS, footballCandidates, robotsAllows } from "./football-feeds"
import {
  BRAND_FALLBACK_IMAGE, TEXT_ARTICLE_STANDARD, publisherOf, slugFor, textArticleHtml, textArticleIssues, textArticleMode,
  type TextArticle, type TextGenre, type TextSource,
} from "./text-article-policy"

const sha = (s: string) => createHash("sha256").update(s).digest("hex")
const plain = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim()
const tokens = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((s) => s.length > 3))

type Candidate = { title: string; sourceUrl: string; [k: string]: unknown }
export type TextArticleResult = { candidate: string; state: "CREATED" | "DRAFT_ONLY" | "SKIPPED" | "FAILED"; reason?: string; issues?: string[]; article_id?: string; preview?: { title: string; dek: string; html: string; sources: string[] } }

const SYSTEM = `Kamu redaktur olahraga Stadione. Tulis berita teks Bahasa Indonesia HANYA dari teks sumber yang diberikan.
Aturan keras:
- Jangan menambah fakta, angka, nama, tanggal atau kutipan yang tidak ada di sumber. Jika ragu, buang.
- Kutipan langsung hanya boleh persis dari sumber, dalam tanda petik.
- Tulis dengan kalimat sendiri; jangan menyalin 12 kata berurutan dari sumber.
- Lead memuat kabar utama. Setiap paragraf membawa informasi baru. Tanpa kalimat pengisi, tanpa "Analisis Stadione".
- Judul menyampaikan isi kabar, maksimal 96 karakter. Dek 40-220 karakter.
- 3-8 paragraf, total 150-650 kata. Tiap paragraf punya subjudul pendek dan source_ids (id sumber yang menopangnya). Gabungan sumber yang dipakai harus dari dua penerbit berbeda.
- Rumor wajib berlabel rumor. Hasil pertandingan hanya jika sumber menyebut final.
Keluaran: satu objek JSON saja: {"title":"","dek":"","paragraphs":[{"heading":"","text":"","source_ids":["s1"]}]}`

async function callWriter(candidate: Candidate, sources: TextSource[], feedback: string[]): Promise<TextArticle> {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error("ANTHROPIC_API_KEY belum diatur untuk penulis artikel teks.")
  const base = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "")
  const body = {
    model: process.env.CMS_TEXT_ARTICLE_MODEL || "claude-haiku-5-5",
    max_tokens: 2500,
    system: SYSTEM,
    messages: [{ role: "user", content: `Topik: ${candidate.title}\n\n${sources.map((s) => `[${s.id}] ${s.url}\n${s.text.slice(0, 9000)}`).join("\n\n---\n\n")}${feedback.length ? `\n\nPerbaiki masalah ini dari percobaan sebelumnya:\n- ${feedback.join("\n- ")}` : ""}` }],
  }
  const res = await fetch(`${base}/v1/messages`, { method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) })
  if (!res.ok) throw new Error(`Penulis gagal (HTTP ${res.status}).`)
  const data = await res.json() as { content?: { type: string; text?: string }[] }
  const text = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("")
  const json = text.match(/\{[\s\S]*\}/)?.[0]
  if (!json) throw new Error("Penulis tidak mengembalikan JSON.")
  return JSON.parse(json) as TextArticle
}

export async function fetchSourceText(url: string, id: string): Promise<TextSource | null> {
  const pub = publisherOf(url)
  if (!pub || NO_AI_PUBLISHERS.includes(pub) || !url.startsWith("https://")) return null
  try {
    if (!(await robotsAllows(url, true))) return null
    const html = (await sourceBytes(url, 2_000_000)).toString("utf8")
    const text = plain(html).slice(0, 30000)
    if (text.length < 600) return null
    return { id, url, text, title: html.match(/<title[^>]*>([^<]{5,160})/i)?.[1]?.trim(), published_at: html.match(/(?:datePublished|article:published_time)["'\s:=]+(?:content=["'])?([^"'<>]{10,40})/i)?.[1] }
  } catch { return null }
}

async function gatherSources(candidate: Candidate, others: Candidate[]): Promise<TextSource[]> {
  const words = tokens(candidate.title)
  const related = others.filter((c) => c.sourceUrl && [...tokens(c.title)].filter((w) => words.has(w)).length >= 3)
  const urls = [...new Set([candidate, ...related].map((c) => String(c.sourceUrl || "")).filter((u) => u.startsWith("https://")))].slice(0, 6)
  const out: TextSource[] = []
  const seen = new Set<string>()
  for (const url of urls) {
    const pub = publisherOf(url)
    if (!pub || seen.has(pub) || out.length >= 3 || NO_AI_PUBLISHERS.includes(pub)) continue
    try {
      if (!(await robotsAllows(url, true))) continue
      const html = (await sourceBytes(url, 2_000_000)).toString("utf8")
      const text = plain(html).slice(0, 20000)
      if (text.length < 600) continue
      seen.add(pub)
      out.push({ id: `s${out.length + 1}`, url, text, title: html.match(/<title[^>]*>([^<]{5,160})/i)?.[1]?.trim(), published_at: html.match(/(?:datePublished|article:published_time)["'\s:=]+(?:content=["'])?([^"'<>]{10,40})/i)?.[1] })
    } catch { /* Unreachable source never becomes evidence. */ }
  }
  return out
}

const relevant = (title: string) => /olahraga|atlet|medali|cabor|sea games|kejuaraan|kejurnas|menpora|koni|noc|arsenal|chelsea|united|madrid|barcelona|premier|champions|juventus|liverpool|serie|bundesliga|liga|persib|persija|pssi|timnas|garuda|sepak bola|futsal|basket|padel|bulutangkis|motogp|tenis|renang|voli|panjat/i.test(title)

/** Writes, validates and (depending on mode) stores text-only articles. dryRun never writes. */
export async function runTextArticles(opts: { dryRun?: boolean; limit?: number } = {}): Promise<{ mode: string; results: TextArticleResult[] }> {
  const mode = textArticleMode()
  if (mode === "off" && !opts.dryRun) return { mode, results: [] }
  const admin = createAdminClient()
  const perDay = Number(process.env.CMS_TEXT_ARTICLES_PER_DAY || 2)
  const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0)
  const { count } = await admin.from("stadione_content_items").select("id", { count: "exact", head: true }).eq("kind", "ARTICLE").contains("editorial_meta", { origin: "TEXT_ARTICLE_V1" }).gte("created_at", startOfDay.toISOString())
  let budget = opts.dryRun ? (opts.limit ?? 3) : Math.max(0, Math.min(opts.limit ?? perDay, perDay - (count || 0)))
  const results: TextArticleResult[] = []
  if (budget <= 0) return { mode, results: [{ candidate: "-", state: "SKIPPED", reason: "Batas artikel teks harian tercapai." }] }

  const { data: run } = await admin.from("stadione_editorial_runs").select("pool").eq("status", "COMPLETED").order("created_at", { ascending: false }).limit(10)
  const pool = run?.find((r) => r.pool?.sources)?.pool
  const poolNews = ((pool?.sources?.google_news?.items || []) as Candidate[]).filter((c) => c.title && c.sourceUrl && relevant(String(c.title)))
  // Indonesian football (Liga, Timnas) comes from feeds that allow automated reading; the pool has little of it.
  const feedNews = (await footballCandidates()) as unknown as Candidate[]
  const news = [...feedNews, ...poolNews]
  const { data: recent } = await admin.from("stadione_content_items").select("title,editorial_meta").eq("kind", "ARTICLE").gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()).limit(300)
  const usedKeys = new Set((recent || []).map((r) => r.editorial_meta?.text_article_key).filter(Boolean))
  const recentTitles = (recent || []).map((r) => tokens(String(r.title || "")))

  for (const candidate of news) {
    if (budget <= 0) break
    const key = sha(String(candidate.sourceUrl))
    const words = tokens(candidate.title)
    if (usedKeys.has(key) || recentTitles.some((t) => [...t].filter((w) => words.has(w)).length >= 4)) continue
    try {
      const sources = await gatherSources(candidate, news)
      if (new Set(sources.map((s) => publisherOf(s.url))).size < 2) { results.push({ candidate: candidate.title, state: "SKIPPED", reason: "Belum ada dua sumber independen yang bisa dibaca." }); continue }
      let article = await callWriter(candidate, sources, [])
      let issues = textArticleIssues(article, sources)
      if (issues.length) { article = await callWriter(candidate, sources, issues); issues = textArticleIssues(article, sources) }
      if (issues.length) { results.push({ candidate: candidate.title, state: "FAILED", reason: "Naskah tidak lolos pemeriksaan.", issues }); continue }
      const html = textArticleHtml(article, sources)
      const preview = { title: article.title, dek: article.dek, html, sources: sources.map((s) => s.url) }
      if (opts.dryRun) { results.push({ candidate: candidate.title, state: "DRAFT_ONLY", preview }); budget--; continue }
      const id = await saveTextArticle(admin, { article, sources, html, mode: mode as "draft" | "auto", key, genre: "NEWS" })
      budget--
      results.push({ candidate: candidate.title, state: "CREATED", article_id: id })
    } catch (error) { results.push({ candidate: candidate.title, state: "FAILED", reason: error instanceof Error ? error.message : "Gagal" }) }
  }
  return { mode, results }
}

export async function saveTextArticle(
  admin: ReturnType<typeof createAdminClient>,
  o: { article: TextArticle; sources: TextSource[]; html: string; mode: "draft" | "auto"; key: string; genre: TextGenre; factCheck?: unknown[]; calculations?: unknown[]; publishAt?: string },
): Promise<string> {
  const id = randomUUID()
  const published = o.mode === "auto"
  const scheduled = !published && Boolean(o.publishAt)
  const { error } = await admin.from("stadione_content_items").insert({
    id, kind: "ARTICLE", format: "ARTICLE", platforms: ["WEBSITE"], slug: slugFor(o.article.title, id), title: o.article.title, excerpt: o.article.dek, body: o.html,
    category: o.genre === "DEEP" ? "Feature" : "Sports Update", status: published ? "PUBLISHED" : scheduled ? "SCHEDULED" : "DRAFT", published_at: published ? new Date().toISOString() : null, scheduled_at: scheduled ? o.publishAt : null,
    assets: [{ type: "image", url: BRAND_FALLBACK_IMAGE, credit: "Stadione", rights_status: "OWNED", clean_photo: true, text_overlay: false }],
    source_url: o.sources[0].url, source_snapshot: { sources: o.sources.map(({ id: sid, url, text, published_at }) => ({ id: sid, url, published_at, sha256: sha(text) })) },
    editorial_meta: { origin: "TEXT_ARTICLE_V1", genre: o.genre, standard: TEXT_ARTICLE_STANDARD, text_article_key: o.key, text_article_mode: o.mode, fact_check_status: "AUTO_CHECKED", fact_check_derived: o.factCheck || [], calculations: o.calculations || [], sources_full: o.sources.map(({ id: sid, url, title, published_at }) => ({ id: sid, url, title, published_at })), rights_status: "CLEARED", source_publishers: [...new Set(o.sources.map((x) => publisherOf(x.url)))] },
  })
  if (error) throw error
  return id
}
