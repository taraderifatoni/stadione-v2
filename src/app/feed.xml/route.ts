import { getPublishedArticles } from "@/lib/cms/public-news"
import { articleUrl, SITE_URL, xmlEscape } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

export async function GET() {
  const articles = await getPublishedArticles(30).catch(() => [])
  const items = articles
    .map((a) => `<item><title>${xmlEscape(a.title)}</title><link>${articleUrl(a.slug)}</link><guid isPermaLink="true">${articleUrl(a.slug)}</guid>${a.published_at ? `<pubDate>${new Date(a.published_at).toUTCString()}</pubDate>` : ""}<description>${xmlEscape(a.excerpt || a.title)}</description></item>`)
    .join("")
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Berita Stadione</title><link>${SITE_URL}/news</link><description>Berita dan cerita olahraga dari Stadione.</description><language>id-ID</language>${items}</channel></rss>`
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" } })
}
