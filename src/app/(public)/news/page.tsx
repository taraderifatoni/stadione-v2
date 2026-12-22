import Link from "next/link"
import { Newspaper } from "lucide-react"
import { TopBar } from "@/components/shared/TopBar"
import { articleImage, formatNewsDate, getPublishedArticles } from "@/lib/cms/public-news"
import { articleUrl, jsonLd, SITE_URL } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

export default async function NewsPage() {
  const articles = await getPublishedArticles(30).catch(() => [])

  const listLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Berita Olahraga Stadione",
    url: `${SITE_URL}/news`,
    inLanguage: "id-ID",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: articles.map((a, i) => ({ "@type": "ListItem", position: i + 1, url: articleUrl(a.slug), name: a.title })),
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
      </div>
    </div>
  )
}
