import type { Metadata } from "next"
import "./news.css"

export const metadata: Metadata = {
  title: "Berita Olahraga | Stadione",
  description: "Berita, laporan pertandingan, dan cerita olahraga terbaru dari Stadione.",
  alternates: { canonical: "/news", types: { "application/rss+xml": "/feed.xml" } },
}

export default function NewsLayout({ children }: { children: React.ReactNode }) {
  return children
}
