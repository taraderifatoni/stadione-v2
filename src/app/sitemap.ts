import type { MetadataRoute } from "next"
import { getPublishedArticles } from "@/lib/cms/public-news"
import { SITE_URL } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const pages = ["", "/venues", "/news", "/merch", "/fitness", "/academy"].map((p) => ({
    url: `${SITE_URL}${p}`,
    lastModified: now,
  }))
  const articles = await getPublishedArticles(500).catch(() => [])
  return [
    ...pages,
    ...articles.map((a) => ({
      url: `${SITE_URL}/news/${a.slug}`,
      lastModified: a.published_at ? new Date(a.published_at) : now,
    })),
  ]
}
