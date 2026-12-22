import "server-only"
import { sourceBytes } from "./engine-media"

/**
 * Topic sources for Indonesian football (Liga, Timnas). Only titles and links are read from a feed;
 * article text is fetched later, once, to write an original summary with attribution.
 * Feeds come from CMS_FOOTBALL_FEEDS (comma separated https URLs) or DEFAULT_FEEDS.
 */
export const DEFAULT_FEEDS: string[] = [
  "https://sport.detik.com/sepakbola/liga-indonesia/rss",
  "https://www.cnnindonesia.com/olahraga/rss",
  "https://feed.liputan6.com/rss/bola",
  "https://sport.detik.com/sepakbola/rss",
]
/** Publishers whose terms forbid automated/AI use of article text: never read as writing sources. */
export const NO_AI_PUBLISHERS = ["antaranews.com"]
const UA = "StadioneEditorial"

export type FeedItem = { title: string; sourceUrl: string; published_at?: string; feed: string }

/** True when robots.txt allows our user agent to fetch `url`. Unknown/unreachable robots.txt means "ask later", not "allowed". */
export async function robotsAllows(url: string, forAi = false): Promise<boolean> {
  const u = new URL(url)
  let txt = ""
  try { txt = (await sourceBytes(`${u.origin}/robots.txt`, 200_000)).toString("utf8") } catch { return false }
  const rules: { agent: string; allow: boolean; path: string }[] = []
  let current: string[] = []
  let lastWasAgent = false
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim()
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/)
    if (!m) continue
    const key = m[1].toLowerCase(), val = m[2].trim()
    if (key === "user-agent") { if (!lastWasAgent) current = []; current.push(val.toLowerCase()); lastWasAgent = true; continue }
    lastWasAgent = false
    if (key === "allow" || key === "disallow") for (const a of current) rules.push({ agent: a, allow: key === "allow", path: val })
  }
  const path = u.pathname + u.search
  const allowedFor = (agent: string) => {
    const mine = rules.filter((r) => r.agent === agent)
    const set = mine.length ? mine : rules.filter((r) => r.agent === "*")
    let best: { allow: boolean; len: number } | null = null
    for (const r of set) {
      if (!r.path) continue
      if (path.startsWith(r.path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length }
    }
    return best ? best.allow : true
  }
  // Text sent to an AI writer must also be allowed for the AI crawlers the site names explicitly.
  const agents = forAi ? [UA.toLowerCase(), "claudebot"] : [UA.toLowerCase()]
  return agents.every(allowedFor)
}

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim()

export function parseFeed(xml: string, feed: string): FeedItem[] {
  const items: FeedItem[] = []
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi)) {
    const block = m[0]
    const title = decode(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "")
    const link = decode(block.match(/<link[^>]*>([^<]+)<\/link>/i)?.[1] || block.match(/<link[^>]*\bhref=["']([^"']+)["']/i)?.[1] || "")
    const date = decode(block.match(/<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\//i)?.[1] || "")
    if (title && /^https:\/\//.test(link)) items.push({ title, sourceUrl: link, published_at: date || undefined, feed })
  }
  return items
}

export function feedUrls(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.CMS_FOOTBALL_FEEDS
  const list = raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_FEEDS
  return list.filter((u) => /^https:\/\//.test(u))
}

/** Recent items (default 48 h) from feeds whose robots.txt allows us. */
export async function footballCandidates(maxAgeHours = 48): Promise<FeedItem[]> {
  const out: FeedItem[] = []
  for (const feed of feedUrls()) {
    try {
      if (!(await robotsAllows(feed))) continue
      const items = parseFeed((await sourceBytes(feed, 1_500_000)).toString("utf8"), feed)
      for (const it of items.slice(0, 20)) {
        const t = it.published_at ? Date.parse(it.published_at) : NaN
        if (!Number.isFinite(t) || Date.now() - t <= maxAgeHours * 3600000) out.push(it)
      }
    } catch { /* A broken feed never blocks other topics. */ }
  }
  return out
}
