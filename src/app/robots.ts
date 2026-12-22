import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/cms/seo"

// Crawler AI (GEO) sengaja diizinkan membaca konten publik: berita, venue, merch.
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"]

export default function robots(): MetadataRoute.Robots {
  const disallow = ["/admin", "/pos", "/api/", "/auth", "/profile", "/my-bookings", "/juara"]
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      ...AI_BOTS.map((userAgent) => ({ userAgent, allow: "/", disallow })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
