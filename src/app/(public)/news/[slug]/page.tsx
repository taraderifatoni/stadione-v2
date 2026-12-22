import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ExternalLink } from "lucide-react"
import { TopBar } from "@/components/shared/TopBar"
import {
  articleBlocks, articleImage, blocksWithReel, formatNewsDate,
  getPublishedArticle, getPublishedArticles, getPublishedReel, relatedArticles,
} from "@/lib/cms/public-news"
import { articleUrl, jsonLd, SITE_URL } from "@/lib/cms/seo"

export const dynamic = "force-dynamic"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const article = await getPublishedArticle(slug).catch(() => null)
  if (!article) return { title: "Berita tidak ditemukan | Stadione", robots: { index: false } }
  const image = articleImage(article)
  const description = article.excerpt || article.title
  return {
    title: `${article.title} | Stadione`,
    description,
    alternates: { canonical: `/news/${article.slug}` },
    openGraph: {
      type: "article",
      title: article.title,
      description,
      url: articleUrl(article.slug),
      publishedTime: article.published_at || undefined,
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: { card: "summary_large_image", title: article.title, description, ...(image ? { images: [image] } : {}) },
  }
}

export default async function NewsDetailPage({ params }: Props) {
  const { slug } = await params
  const article = await getPublishedArticle(slug).catch(() => null)
  if (!article) notFound()
  const image = articleImage(article)
  const [reel, candidates] = await Promise.all([
    getPublishedReel(article.id).catch(() => null),
    getPublishedArticles(60).catch(() => []),
  ])
  const blocks = blocksWithReel(articleBlocks(article.body), reel)
  const related = relatedArticles(article, candidates)

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.excerpt || article.title,
    inLanguage: "id-ID",
    mainEntityOfPage: articleUrl(article.slug),
    datePublished: article.published_at || undefined,
    dateModified: article.published_at || undefined,
    articleSection: article.category || "Sports",
    ...(image ? { image: [image] } : {}),
    author: { "@type": "Organization", name: "Redaksi Stadione", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Stadione", url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` } },
  }
  const crumbsLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Beranda", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Berita", item: `${SITE_URL}/news` },
      { "@type": "ListItem", position: 3, name: article.title, item: articleUrl(article.slug) },
    ],
  }

  return (
    <div className="pub">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd([articleLd, crumbsLd]) }} />
      <TopBar title="Berita" mobileOnly />
      <article className="pub-page pub-article">
        <Link href="/news" className="pub-article-back"><ArrowLeft size={17} aria-hidden="true" />Kembali ke Berita</Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img className="pub-article-cover" src={image} alt={article.title} /> : null}
        <span className="pub-news-cat">{article.category || "Sports Update"}</span>
        <h1>{article.title}</h1>
        <time className="pub-news-date" dateTime={article.published_at || undefined}>{formatNewsDate(article.published_at)}</time>
        {article.excerpt ? <p className="pub-article-lead">{article.excerpt}</p> : null}
        <div>
          {blocks.map((block, index) =>
            block.type === "heading" ? (
              <h2 key={index}>{block.text}</h2>
            ) : block.type === "instagram" ? (
              <figure key={index}>
                <iframe loading="lazy" title="Reels Instagram Stadione" src={block.embedUrl} scrolling="no" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                <figcaption>
                  <a href={block.url} target="_blank" rel="noreferrer">Tonton langsung di Instagram <ExternalLink size={13} aria-hidden="true" style={{ verticalAlign: "-2px" }} /></a>
                </figcaption>
              </figure>
            ) : block.type === "table" ? (
              <div key={index} className="pub-table-wrap">
                <table className="pub-table">
                  {block.caption ? <caption>{block.caption}</caption> : null}
                  <thead><tr>{block.header.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                  <tbody>{block.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
                </table>
              </div>
            ) : block.type === "sources" ? (
              <ul key={index} className="pub-sources">
                {block.items.map((item) => (
                  <li key={item.url}><a href={item.url} target="_blank" rel="noopener nofollow">{item.label}</a></li>
                ))}
              </ul>
            ) : (
              <p key={index}>{block.text}</p>
            ),
          )}
        </div>
        {related.length ? (
          <section className="pub-related" aria-labelledby="related-title">
            <h2 id="related-title">Baca juga</h2>
            {related.map((item) => {
              const img = articleImage(item)
              return (
                <Link key={item.id} href={`/news/${item.slug}`} className="pub-related-item">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt="" loading="lazy" /> : null}
                  <div><span className="pub-news-cat">{item.category}</span><h3>{item.title}</h3></div>
                </Link>
              )
            })}
          </section>
        ) : null}
      </article>
    </div>
  )
}
