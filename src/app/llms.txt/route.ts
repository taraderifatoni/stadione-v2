import { getPublishedArticles } from "@/lib/cms/public-news"
import { articleUrl, SITE_URL } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

export async function GET() {
  const articles = await getPublishedArticles(50).catch(() => [])
  const lines = [
    "# Stadione",
    "",
    "> Platform olahraga Indonesia: booking lapangan (futsal, mini soccer, basket), fitness, akademi, merch, dan berita olahraga.",
    "",
    "## Halaman utama",
    `- [Cari venue](${SITE_URL}/venues): daftar venue dan lapangan yang bisa dibooking`,
    `- [Berita](${SITE_URL}/news): berita dan cerita olahraga, Bahasa Indonesia`,
    `- [Merch](${SITE_URL}/merch): merchandise klub dan komunitas`,
    `- [Fitness](${SITE_URL}/fitness) dan [Akademi](${SITE_URL}/academy)`,
    `- [RSS](${SITE_URL}/feed.xml) dan [Sitemap](${SITE_URL}/sitemap.xml)`,
    "",
    "## Artikel terbaru",
    ...articles.map((a) => `- [${a.title}](${articleUrl(a.slug)})${a.excerpt ? `: ${a.excerpt.replace(/\s+/g, " ").slice(0, 160)}` : ""}`),
    "",
  ]
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600" } })
}
