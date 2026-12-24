import Link from "next/link"
import { Newspaper } from "lucide-react"
import type { Metadata } from "next"
import { articleImage, getArticleCategories, getPublishedArticlesPage, readMinutes } from "@/lib/cms/public-news"
import { articleUrl, jsonLd, SITE_URL } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

/** Foto cadangan berwarna bila artikel belum punya gambar. */
const FALLBACK_PHOTO = "/photos/p2.jpg"

type Props = { searchParams: Promise<{ page?: string; kategori?: string }> }

const pageOf = (raw?: string) => {
  const n = Number.parseInt(raw || "1", 10)
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : 1
}
const pageHref = (n: number, kategori?: string) => {
  const p = new URLSearchParams()
  if (kategori) p.set("kategori", kategori)
  if (n > 1) p.set("page", String(n))
  const q = p.toString()
  return q ? `/news?${q}` : "/news"
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = await searchParams
  const page = pageOf(sp.page)
  const kategori = (sp.kategori || "").slice(0, 60) || undefined
  const { pages } = await getPublishedArticlesPage(page, undefined, kategori).catch(() => ({ pages: 1 }))
  const current = Math.min(page, pages)
  return {
    title: current > 1 ? `Berita Olahraga Stadione, halaman ${current}` : "Berita Olahraga Stadione",
    alternates: { canonical: `${SITE_URL}${pageHref(current, kategori)}` },
    pagination: {
      previous: current > 1 ? `${SITE_URL}${pageHref(current - 1, kategori)}` : null,
      next: current < pages ? `${SITE_URL}${pageHref(current + 1, kategori)}` : null,
    },
  }
}

export default async function NewsPage({ searchParams }: Props) {
  const sp = await searchParams
  const requested = pageOf(sp.page)
  const kategori = (sp.kategori || "").slice(0, 60) || undefined
  const [{ items: articles, pages }, categories] = await Promise.all([
    getPublishedArticlesPage(requested, undefined, kategori).catch(() => ({ items: [], pages: 1 })),
    getArticleCategories().catch(() => [] as string[]),
  ])
  const page = Math.min(requested, pages)
  const [lead, ...rest] = articles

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
    <div className="nw">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(listLd) }} />
      <div className="nw-wrap">
        <h1 className="nw-h1">Berita</h1>
        {categories.length > 0 && (
          <nav className="nw-chips" aria-label="Saring kategori">
            <Link href="/news" className={`nw-chip${!kategori ? " on" : ""}`}>Semua</Link>
            {categories.map((c) => (
              <Link key={c} href={pageHref(1, c)} className={`nw-chip${kategori === c ? " on" : ""}`}>{c}</Link>
            ))}
          </nav>
        )}

        {articles.length === 0 ? (
          <div className="nw-empty">
            <Newspaper size={28} aria-hidden="true" />
            <h2>Belum ada berita</h2>
            <p>Artikel yang sudah terbit akan muncul di sini.</p>
          </div>
        ) : (
          <>
            {lead && (
              <Link href={`/news/${lead.slug}`} className="nw-lead">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={articleImage(lead) || FALLBACK_PHOTO} alt="" />
                <span className="nw-lead-tx">
                  <strong>{lead.title}</strong>
                  <span>{lead.category || "Berita"} &middot; {readMinutes(lead.body)} menit baca</span>
                </span>
              </Link>
            )}
            <div className="nw-list">
              {rest.map((article) => {
                const image = articleImage(article)
                return (
                  <Link key={article.id} href={`/news/${article.slug}`} className="nw-item">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image || FALLBACK_PHOTO} alt="" loading="lazy" />
                    <span className="nw-item-tx">
                      <strong>{article.title}</strong>
                      <span>{article.category || "Berita"} &middot; {readMinutes(article.body)} menit</span>
                    </span>
                  </Link>
                )
              })}
            </div>
          </>
        )}

        {pages > 1 ? (
          <nav className="nw-pager" aria-label="Halaman berita">
            {page > 1 ? <Link href={pageHref(page - 1, kategori)} rel="prev">Sebelumnya</Link> : null}
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              n === page
                ? <span key={n} aria-current="page"><strong>{n}</strong></span>
                : <Link key={n} href={pageHref(n, kategori)}>{n}</Link>
            ))}
            {page < pages ? <Link href={pageHref(page + 1, kategori)} rel="next">Berikutnya</Link> : null}
          </nav>
        ) : null}
      </div>
    </div>
  )
}
