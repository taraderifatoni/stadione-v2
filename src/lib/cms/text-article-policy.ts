// Pure rules for text-only articles (no Reels, no footage). No I/O so it can be unit tested.
export const TEXT_ARTICLE_STANDARD = "STADIONE_TEXT_ARTICLE_V1"
/** Brand image owned by Stadione: the only image used until a cleared photo exists. */
export const BRAND_FALLBACK_IMAGE = "https://stadione.pro/og/stadione-og.png"

export type TextArticleMode = "off" | "draft" | "auto"
/** Default is "off". "draft" saves for editor review, "auto" publishes by itself. */
export function textArticleMode(env: NodeJS.ProcessEnv = process.env): TextArticleMode {
  const v = (env.CMS_TEXT_ARTICLES || "").trim().toLowerCase()
  return v === "draft" || v === "auto" ? v : "off"
}

export type TextSource = { id: string; url: string; text: string; title?: string; published_at?: string }
export type TextParagraph = { heading: string; text: string; source_ids: string[] }
export type TextArticle = { title: string; dek: string; paragraphs: TextParagraph[] }

const MULTI_PART_TLD = /\.(co|com|or|go|ac|web|my)\.id$/i
/** Publisher identity = registrable domain, so mirror/subdomains of one outlet count once. */
export function publisherOf(url: string): string {
  let host = ""
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, "") } catch { return "" }
  const parts = host.split(".")
  const keep = MULTI_PART_TLD.test(host) ? 3 : 2
  return parts.slice(-keep).join(".")
}

const norm = (s: string) => s.toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()
const editorialLabel = /analisis\s+stadione\s*:|brief redaksi|review wajib|redaksi perlu melengkapi|informasi ini sedang menjadi perhatian publik/i
const filler = /tidak ada kemenangan yang lahir hanya dari ucapan|bukan (?:kepastian|jaminan) (?:tentang )?hasil|permainan di lapangan yang akan menentukan hasil/i
const processHeadline = /^(kutipan\b|fakta utama$|urutan kejadian$|apa yang terjadi\??$|apa artinya untuk penggemar\??$)/i

function longestSharedRun(a: string[], bSet: Set<string>, n: number) {
  for (let i = 0; i + n <= a.length; i++) if (bSet.has(a.slice(i, i + n).join(" "))) return true
  return false
}
const ngrams = (words: string[], n: number) => {
  const out = new Set<string>()
  for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(" "))
  return out
}

export function textArticleIssues(article: TextArticle | undefined, sources: TextSource[]): string[] {
  if (!article) return ["Naskah kosong."]
  const errors: string[] = []
  const byId = new Map(sources.map((s) => [s.id, s]))
  const publishers = new Set(sources.map((s) => publisherOf(s.url)).filter(Boolean))
  if (publishers.size < 2) errors.push("Butuh minimal dua sumber dari penerbit independen.")

  if (!article.title?.trim() || article.title.length > 96) errors.push("Judul wajib ada dan maksimal 96 karakter.")
  if (processHeadline.test(article.title || "")) errors.push("Judul harus menyampaikan isi berita.")
  if (!article.dek?.trim() || article.dek.length < 40 || article.dek.length > 220) errors.push("Dek 40-220 karakter.")
  const paragraphs = Array.isArray(article.paragraphs) ? article.paragraphs : []
  if (paragraphs.length < 3 || paragraphs.length > 8) errors.push("Artikel 3-8 paragraf.")
  const words = paragraphs.reduce((n, p) => n + (p.text || "").split(/\s+/).filter(Boolean).length, 0)
  if (words < 150 || words > 650) errors.push(`Panjang naskah ${words} kata; harus 150-650.`)

  const cited = new Set<string>()
  const sourceNgrams = new Map(sources.map((s) => [s.id, ngrams(norm(s.text).split(" "), 12)]))
  const sourceNorm = new Map(sources.map((s) => [s.id, norm(s.text)]))
  const sourceRaw = new Map(sources.map((s) => [s.id, s.text.replace(/\s+/g, " ")]))
  paragraphs.forEach((p, i) => {
    const label = `Paragraf ${i + 1}`
    const ids = Array.isArray(p.source_ids) ? p.source_ids : []
    if (!p.heading?.trim() || p.heading.length > 96 || !p.text?.trim()) errors.push(`${label}: lengkapi subjudul dan isi.`)
    if (!ids.length || ids.some((id) => !byId.has(id))) { errors.push(`${label}: wajib merujuk sumber yang valid.`); return }
    ids.forEach((id) => cited.add(id))
    if (processHeadline.test(p.heading || "")) errors.push(`${label}: subjudul membicarakan proses redaksi.`)
    if (editorialLabel.test(`${p.heading} ${p.text}`) || filler.test(p.text || "")) errors.push(`${label}: buang label redaksi atau kalimat pengisi.`)
    const text = p.text || ""
    // Every number must come from a cited source.
    const evidence = ids.map((id) => sourceNorm.get(id) || "").join(" ")
    for (const num of new Set(text.match(/\d[\d.,]*/g) || [])) {
      const n = norm(num.replace(/[.,]+$/, ""))
      if (n && !evidence.includes(n)) errors.push(`${label}: angka "${num}" tidak ada pada sumber yang dirujuk.`)
    }
    // Direct quotes must be verbatim from a cited source.
    for (const m of text.matchAll(/["“]([^"”]{12,})["”]/g)) {
      const q = norm(m[1])
      if (!ids.some((id) => (sourceNorm.get(id) || "").includes(q))) errors.push(`${label}: kutipan langsung tidak ditemukan pada sumber.`)
    }
    // Not a copy of the source text.
    // Verbatim quotes are checked separately above; the copy guard covers the writer's own prose.
    const mine = norm(text.replace(/["“][^"”]{12,}["”]/g, " ")).split(" ")
    if (ids.some((id) => longestSharedRun(mine, sourceNgrams.get(id) || new Set(), 12))) errors.push(`${label}: terlalu mirip teks sumber; tulis ulang dengan kalimat sendiri.`)
    void sourceRaw
  })
  if (new Set([...cited].map((id) => publisherOf(byId.get(id)!.url))).size < 2) errors.push("Isi artikel harus bertumpu pada dua penerbit berbeda.")
  if (editorialLabel.test(`${article.title} ${article.dek}`)) errors.push("Judul/dek mengandung label proses redaksi.")
  return [...new Set(errors)]
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!))
/** HTML body for stadione_content_items.body. Sources are listed at the end with their URLs. */
export function textArticleHtml(article: TextArticle, sources: TextSource[]): string {
  let heading = ""
  const body = article.paragraphs.map((p) => {
    const h = p.heading !== heading ? `<h2>${esc(p.heading)}</h2>` : ""
    heading = p.heading
    return `${h}<p>${esc(p.text)}</p>`
  }).join("")
  const used = new Set(article.paragraphs.flatMap((p) => p.source_ids))
  const list = sources.filter((s) => used.has(s.id)).map((s) => `${s.title ? s.title + " - " : ""}${publisherOf(s.url)}: ${s.url}`)
  return `${body}<h2>Sumber</h2>${list.map((l) => `<p>${esc(l)}</p>`).join("")}`
}

export function slugFor(title: string, key: string) {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80) + "-" + key.slice(0, 8)
}
