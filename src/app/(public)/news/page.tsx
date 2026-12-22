import Link from "next/link"
import { Newspaper } from "lucide-react"
import { TopBar } from "@/components/shared/TopBar"
import type { Metadata } from "next"
import { articleImage, formatNewsDate, getPublishedArticlesPage } from "@/lib/cms/public-news"
import { articleUrl, jsonLd, SITE_URL } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

type Props = { searchParams: Promise<{ page?: string }> }

const pageOf = (raw?: string) => {
  const n = Number.parseInt(raw || "1", 10)
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : 1
}
const pageHref = (n: number) => (n <= 1 ? "/news" : `/news?page=${n}`)

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageOf((await searchParams).page)
  const { pages } = await getPublishedArticlesPage(page).catch(() => ({ pages: 1 }))
  const current = Math.min(page, pages)
  return {
    title: current > 1 ? `Berita Olahraga Stadione, halaman ${current}` : "Berita Olahraga Stadione",
    alternates: { canonical: `${SITE_URL}${pageHref(current)}` },
    pagination: {
      previous: current > 1 ? `${SITE_URL}${pageHref(current - 1)}` : null,
      next: current < pages ? `${SITE_URL}${pageHref(current + 1)}` : null,
    },
  }
}

export default async function NewsPage({ searchParams }: Props) {
  const requested = pageOf((await searchParams).page)
  const { items: articles, pages } = await getPublishedArticlesPage(requested).catch(() => ({ items: [], pages: 1 }))
  const page = Math.min(requested, pages)

  const listLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Berita Olahraga Stadione",
    url: `${SITE_URL}/news`,
    inLanguage: "id-ID",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: articles.map((a, i) => ({ "@type": "ListItem", position: (page - 1) * 24 + i + 1, url: articleUrl(a.slug), name: a.title })),
    },
  }

  return (
    <div className="pub">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(listLd) }} />
      <TopBar title="Berita" mobileOnly />
      <div className="pub-page">
        <header className="pub-news-hero">
          <p className="pub-news-kicker">Stadione Newsroom</p>
          <h1 className="pub-page-title">Cerita olahraga, dibaca sampai tuntas.</h1>
          <p className="pub-page-sub">Laporan pertandingan, kabar klub, dan cerita dari lapangan.</p>
        </header>

        {articles.length === 0 ? (
          <div className="pub-empty">
            <Newspaper size={28} aria-hidden="true" />
            <h2>Belum ada berita</h2>
            <p>Artikel yang sudah terbit akan muncul di sini.</p>
          </div>
        ) : (
          <div className="pub-news-grid">
            {articles.map((article, index) => {
              const image = articleImage(article)
              return (
                <Link key={article.id} href={`/news/${article.slug}`} className={`pub-news-card${index === 0 ? " pub-news-card--lead" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {image ? <img src={image} alt="" loading={index < 2 ? "eager" : "lazy"} /> : null}
                  <div className="pub-news-body">
                    <span className="pub-news-cat">{article.category || "Sports Update"}</span>
                    <h2 className="pub-news-title">{article.title}</h2>
                    {article.excerpt ? <p className="pub-news-excerpt">{article.excerpt}</p> : null}
                    <time className="pub-news-date" dateTime={article.published_at || undefined}>{formatNewsDate(article.published_at)}</time>
                  </div>
                </Link>
              )
            })}
          </div>
        )}

        {pages > 1 ? (
          <nav className="pub-news-pager" aria-label="Halaman berita" style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", margin: "32px 0" }}>
            {page > 1 ? <Link href={pageHref(page - 1)} rel="prev">Sebelumnya</Link> : null}
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              n === page
                ? <span key={n} aria-current="page"><strong>{n}</strong></span>
                : <Link key={n} href={pageHref(n)}>{n}</Link>
            ))}
            {page < pages ? <Link href={pageHref(page + 1)} rel="next">Berikutnya</Link> : null}
          </nav>
        ) : null}
      </div>
    </div>
  )
}
