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
export type ArticleTable = { caption?: string; header: string[]; rows: string[][] }
export type TextParagraph = { heading: string; text: string; source_ids: string[]; table?: ArticleTable }
/** A figure the article computed itself (win rate, difference...). Inputs are kept with the draft so it can be re-checked. */
export type Calculation = { label: string; inputs: { name: string; value: number; source_id: string }[]; formula: string; result: number; unit?: string }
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

/** Government/official domains. An official source plus an outlet's own reporting is accepted. */
export const isOfficialSource = (url: string) => /\.go\.id$/.test(publisherOf(url)) || OFFICIAL_DOMAINS.includes(publisherOf(url))
const OFFICIAL_DOMAINS = ["pssi.org", "ligaindonesiabaru.com", "pssi.or.id", "persib.co.id", "persija.id", "koni.or.id", "noc-indonesia.or.id"]

const BRAND_ALIASES: Record<string, string[]> = { "antaranews.com": ["antara"], "kompas.com": ["kompas"], "detik.com": ["detik"], "liputan6.com": ["liputan6"], "jawapos.com": ["jawa pos"] }
const brandsOf = (url: string) => { const pub = publisherOf(url); const label = pub.split(".")[0]; return [label, ...(BRAND_ALIASES[pub] || [])] }
const withoutQuotes = (t: string) => t.replace(/["“][^"”]{12,}["”]/g, " ")
const ATTRIBUTION = (brand: string) => new RegExp(`(dikutip dari|mengutip|dilansir dari|diberitakan|menurut|laporan|via|sumber:?)\\s+(?:media\\s+|situs\\s+|kantor berita\\s+)?${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i")
const attributes = (a: TextSource, b: TextSource) => brandsOf(b.url).some((brand) => brand.length > 2 && ATTRIBUTION(brand).test(a.text))
const copies = (a: TextSource, b: TextSource) => {
  const x = ngrams(norm(withoutQuotes(a.text)).split(" "), 8)
  const y = ngrams(norm(withoutQuotes(b.text)).split(" "), 8)
  let shared = 0
  for (const g of x) if (y.has(g) && ++shared >= 3) return true
  return false
}
/** True when `a` repeats `b`: it names b as its origin, or shares long runs of b's wording outside quotes. */
export const derivedFrom = (a: TextSource, b: TextSource) => attributes(a, b) || copies(a, b)
/** Independent = different outlets and neither repeats the other. Official source + an outlet's own reporting is allowed. */
export function independent(a: TextSource, b: TextSource): boolean {
  if (publisherOf(a.url) === publisherOf(b.url)) return false
  if (!derivedFrom(a, b) && !derivedFrom(b, a)) return true
  for (const [official, outlet] of [[a, b], [b, a]]) {
    if (isOfficialSource(official.url) && !isOfficialSource(outlet.url) && attributes(outlet, official) && !copies(outlet, official) && !derivedFrom(official, outlet)) return true
  }
  return false
}
export function hasIndependentPair(list: TextSource[]): boolean {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (independent(list[i], list[j])) return true
  return false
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

export type TextGenre = "NEWS" | "DEEP"
const LIMITS = { NEWS: { paragraphs: [3, 8], words: [150, 650] }, DEEP: { paragraphs: [6, 20], words: [700, 2800] } } as const
const OUTLET_ATTRIBUTION = /\b(menurut|dikutip dari|mengutip|dilansir|dilaporkan oleh|tulis|ditulis|kata|catat|mencatat|menilai|menyebut)\s+(?:media\s+|situs\s+|laporan\s+)?(detik(?:sport)?|liputan6|cnn indonesia|kompas|antara|tribun|wikipedia|transfermarkt|bola\.com|suara\.com)\b/i
const NUMBER_WORDS: [string, string][] = [["dua", "2"], ["tiga", "3"], ["empat", "4"], ["lima", "5"], ["enam", "6"], ["tujuh", "7"], ["delapan", "8"], ["sembilan", "9"], ["sepuluh", "10"], ["sebelas", "11"]]
const SENSITIVE = /diduga|dituduh|tuduhan|korupsi|penipuan|pelecehan|skandal|menggelapkan|pidana|tersangka|terlibat|dipecat|suap|pengaturan skor|match fixing|doping|rasis/i

export function textArticleIssues(article: TextArticle | undefined, sources: TextSource[], genre: TextGenre = "NEWS", calcs: Calculation[] = []): string[] {
  if (!article) return ["Naskah kosong."]
  const errors: string[] = []
  const byId = new Map(sources.map((s) => [s.id, s]))
  if (!hasIndependentPair(sources)) errors.push("Butuh minimal dua sumber independen (penerbit berbeda dan tidak saling mengulang; sumber resmi + liputan sendiri satu media boleh).")

  const maxTitle = genre === "DEEP" ? 120 : 96
  if (!article.title?.trim() || article.title.length > maxTitle) errors.push(`Judul wajib ada dan maksimal ${maxTitle} karakter.`)
  if (processHeadline.test(article.title || "")) errors.push("Judul harus menyampaikan isi berita.")
  const maxDek = genre === "DEEP" ? 280 : 220
  if (!article.dek?.trim() || article.dek.length < 40 || article.dek.length > maxDek) errors.push(`Dek 40-${maxDek} karakter.`)
  const paragraphs = Array.isArray(article.paragraphs) ? article.paragraphs : []
  const lim = LIMITS[genre]
  if (paragraphs.length < lim.paragraphs[0] || paragraphs.length > lim.paragraphs[1]) errors.push(`Artikel ${lim.paragraphs[0]}-${lim.paragraphs[1]} paragraf.`)
  const words = paragraphs.reduce((n, p) => n + (p.text || "").split(/\s+/).filter(Boolean).length, 0)
  if (words < lim.words[0] || words > lim.words[1]) errors.push(`Panjang naskah ${words} kata; harus ${lim.words[0]}-${lim.words[1]}.`)
  if (genre === "DEEP" && sources.length < 3) errors.push("Artikel mendalam butuh minimal tiga sumber.")

  // Figures the article computed itself are verified through calculationIssues, not by looking them up in a source.
  const derivedNums = new Set<string>()
  for (const c of calcs) if (Number.isFinite(c?.result)) for (const d of [0, 1, 2]) { derivedNums.add(norm(c.result.toFixed(d))); derivedNums.add(norm(c.result.toFixed(d).replace(".", ","))) }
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
    if (SENSITIVE.test(p.text || "")) {
      const own = ids.map((id) => byId.get(id)!)
      if (!hasIndependentPair(own) && !own.some((x) => isOfficialSource(x.url))) errors.push(`${label}: klaim sensitif tentang orang/lembaga butuh dua sumber independen atau sumber resmi.`)
    }
    if (processHeadline.test(p.heading || "")) errors.push(`${label}: subjudul membicarakan proses redaksi.`)
    if (editorialLabel.test(`${p.heading} ${p.text}`) || filler.test(p.text || "")) errors.push(`${label}: buang label redaksi atau kalimat pengisi.`)
    const text = p.text || ""
    // Every number must come from a cited source.
    const evidence = ids.map((id) => sourceNorm.get(id) || "").join(" ")
    for (const num of new Set(text.match(/\d[\d.,]*/g) || [])) {
      const n = norm(num.replace(/[.,]+$/, ""))
      if (n && !evidence.includes(n) && !derivedNums.has(n)) errors.push(`${label}: angka "${num}" tidak ada pada sumber yang dirujuk.`)
    }
    // Numbers written as words ("enam gol") must also appear, as word or digit, in a cited source.
    for (const [word, digit] of NUMBER_WORDS) {
      if (new RegExp(`\\b${word}\\b`, "i").test(text) && !new RegExp(`\\b${word}\\b|\\b${digit}\\b`, "i").test(evidence)) errors.push(`${label}: bilangan "${word}" tidak ada pada sumber yang dirujuk; periksa angka turunan.`)
    }
    if (p.table) {
      const t = p.table
      if (!Array.isArray(t.header) || !t.header.length || !Array.isArray(t.rows) || !t.rows.length || t.rows.some((r) => r.length !== t.header.length)) errors.push(`${label}: tabel tidak rapi (header/baris tidak sama panjang).`)
      else for (const cell of t.rows.flat()) for (const num of new Set(String(cell).match(/\d[\d.,]*/g) || [])) {
        const n = norm(num.replace(/[.,]+$/, ""))
        if (n && !evidence.includes(n) && !derivedNums.has(n)) errors.push(`${label}: angka "${num}" di tabel tidak ada pada sumber atau perhitungan.`)
      }
    }
    if (genre === "DEEP" && OUTLET_ATTRIBUTION.test(text)) errors.push(`${label}: artikel mendalam tidak menyebut nama media sebagai rujukan di dalam teks; sumber disimpan terpisah, kutipan tetap menyebut orangnya.`)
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
  if (!hasIndependentPair([...cited].map((id) => byId.get(id)!))) errors.push("Isi artikel harus bertumpu pada dua sumber independen.")
  if (genre === "DEEP" && cited.size < 3) errors.push("Artikel mendalam harus benar-benar merujuk minimal tiga sumber.")
  if (editorialLabel.test(`${article.title} ${article.dek}`)) errors.push("Judul/dek mengandung label proses redaksi.")
  return [...new Set(errors)]
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!))
const tableHtml = (t: ArticleTable) => `<table>${t.caption ? `<caption>${esc(t.caption)}</caption>` : ""}<thead><tr>${t.header.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
/** HTML body for stadione_content_items.body. News lists its sources with links at the end; deep articles keep sources in editorial_meta instead. */
export function textArticleHtml(article: TextArticle, sources: TextSource[], opts: { showSources?: boolean } = { showSources: true }): string {
  let heading = ""
  const body = article.paragraphs.map((p) => {
    const h = p.heading !== heading ? `<h2>${esc(p.heading)}</h2>` : ""
    heading = p.heading
    return `${h}<p>${esc(p.text)}</p>${p.table ? tableHtml(p.table) : ""}`
  }).join("")
  if (!opts.showSources) return body
  const used = new Set(article.paragraphs.flatMap((p) => p.source_ids))
  const list = sources.filter((s) => used.has(s.id) && /^https:\/\//.test(s.url))
  return `${body}<h2>Sumber</h2><ul>${list.map((s) => `<li><a href="${esc(s.url)}" rel="noopener nofollow">${esc((s.title ? s.title + " - " : "") + publisherOf(s.url))}</a></li>`).join("")}</ul>`
}

// ---- Calculations: safe arithmetic over named inputs.
function evalFormula(formula: string, vars: Record<string, number>): number {
  const tokens = formula.match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|[()+\-*/]/g) || []
  if (tokens.join("") !== formula.replace(/\s+/g, "")) throw new Error("rumus memuat karakter tidak diizinkan")
  let i = 0
  const peek = () => tokens[i], next = () => tokens[i++]
  function primary(): number {
    const t = next()
    if (t === undefined) throw new Error("rumus tidak lengkap")
    if (t === "(") { const v = expr(); if (next() !== ")") throw new Error("kurung tidak seimbang"); return v }
    if (t === "-") return -primary()
    if (/^\d/.test(t)) return Number(t)
    if (t in vars) return vars[t]
    throw new Error(`variabel ${t} tidak ada di inputs`)
  }
  function term(): number { let v = primary(); while (peek() === "*" || peek() === "/") { const op = next(); const r = primary(); v = op === "*" ? v * r : v / r } return v }
  function expr(): number { let v = term(); while (peek() === "+" || peek() === "-") { const op = next(); const r = term(); v = op === "+" ? v + r : v - r } return v }
  const out = expr()
  if (i !== tokens.length) throw new Error("rumus tidak valid")
  return out
}
const fmt = (n: number, d: number, comma: boolean) => { const x = n.toFixed(d); return comma ? x.replace(".", ",") : x }
/** Every calculation must be reproducible from saved inputs that occur in their source, and its result must appear in the article. */
export function calculationIssues(calcs: Calculation[] | undefined, article: TextArticle, sources: TextSource[]): string[] {
  const errors: string[] = []
  const list = Array.isArray(calcs) ? calcs : []
  if (list.length < 2) errors.push("Artikel mendalam butuh minimal 2 perhitungan (calculations) beserta input dan rumusnya.")
  const byId = new Map(sources.map((s) => [s.id, s]))
  const text = article.paragraphs.map((p) => p.text + " " + (p.table ? [...p.table.header, ...p.table.rows.flat()].join(" ") : "")).join(" ")
  list.forEach((c, i) => {
    const label = `Perhitungan ${i + 1} (${c?.label || "?"})`
    try {
      if (!c?.label || !Array.isArray(c.inputs) || !c.inputs.length || typeof c.formula !== "string" || !Number.isFinite(c.result)) { errors.push(`${label}: lengkapi label, inputs, formula, result.`); return }
      const vars: Record<string, number> = {}
      for (const inp of c.inputs) {
        const src = byId.get(inp.source_id)
        if (!inp.name || !Number.isFinite(inp.value) || !src) { errors.push(`${label}: input ${inp.name || "?"} tanpa sumber valid.`); continue }
        const digits = String(inp.value).replace(".", "[.,]")
        if (!new RegExp(`(^|[^\\d])${digits}($|[^\\d])`).test(src.text)) errors.push(`${label}: nilai ${inp.value} untuk ${inp.name} tidak ditemukan pada sumber ${inp.source_id}.`)
        vars[inp.name] = inp.value
      }
      const got = evalFormula(c.formula, vars)
      if (!Number.isFinite(got) || Math.abs(got - c.result) > Math.max(0.051, Math.abs(c.result) * 0.002)) errors.push(`${label}: rumus menghasilkan ${Number.isFinite(got) ? got.toFixed(3) : "tak hingga"}, bukan ${c.result}.`)
      const shown = [0, 1, 2].flatMap((d) => [fmt(c.result, d, true), fmt(c.result, d, false)])
      if (!shown.some((x) => new RegExp(`(^|[^\\d])${x.replace(".", "\\.")}($|[^\\d])`).test(text))) errors.push(`${label}: hasil ${c.result} tidak tampil di artikel.`)
    } catch (e) { errors.push(`${label}: ${e instanceof Error ? e.message : "gagal dihitung"}.`) }
  })
  return errors
}

export function slugFor(title: string, key: string) {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80) + "-" + key.slice(0, 8)
}
