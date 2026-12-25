import type { Metadata } from "next"
import Link from "next/link"
import PublicNotFound from "../../not-found"
import { ExternalLink } from "lucide-react"
import {
  articleBlocks, articleCta, articleImage, blocksWithReel, readMinutes,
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
  // Tidak memakai notFound(): di rute ini ia menghasilkan halaman kosong tanpa header dan menu bawah.
  // Kerangka publik tetap tampil; mesin pencari diberi noindex lewat generateMetadata.
  if (!article) return <PublicNotFound />
  const image = articleImage(article)
  const [reel, candidates] = await Promise.all([
    getPublishedReel(article.id).catch(() => null),
    getPublishedArticles(60).catch(() => []),
  ])
  const blocks = blocksWithReel(articleBlocks(article.body), reel)
  const related = relatedArticles(article, candidates)
  const cta = articleCta(article)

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
    <div className="nw">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd([articleLd, crumbsLd]) }} />
      <article className="nw-art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img className="nw-cover" src={image} alt={article.title} /> : null}
        <div className="nw-art-in">
        <Link href="/news" className="nw-back">&larr; Semua berita</Link>
        <h1>{article.title}</h1>
        <p className="nw-meta">{article.category || "Berita"} &middot; {readMinutes(article.body)} menit baca</p>
        {article.excerpt ? <p className="nw-lede">{article.excerpt}</p> : null}
        <div className="nw-body">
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
              <div key={index} className="nw-table-wrap">
                <table className="nw-table">
                  {block.caption ? <caption>{block.caption}</caption> : null}
                  <thead><tr>{block.header.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                  <tbody>{block.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
                </table>
              </div>
            ) : block.type === "sources" ? (
              <ul key={index} className="nw-sources">
                {block.items.map((item) => (
                  <li key={item.url}><a href={item.url} target="_blank" rel="noopener nofollow">{item.label}</a></li>
                ))}
              </ul>
            ) : (
              <p key={index}>{block.text}</p>
            ),
          )}
        </div>

        <aside className="nw-cta" aria-label="Ajakan">
          <strong>{cta.title}</strong>
          <span>{cta.text}</span>
          <Link href={cta.href} className="nw-cta-btn">{cta.label}</Link>
        </aside>

        {related.length ? (
          <section className="nw-related" aria-labelledby="related-title">
            <h2 id="related-title">Baca juga</h2>
            {related.map((item) => {
              const img = articleImage(item)
              return (
                <Link key={item.id} href={`/news/${item.slug}`} className="nw-rel">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt="" loading="lazy" /> : null}
                  <strong>{item.title}</strong>
                </Link>
              )
            })}
          </section>
        ) : null}
        </div>
      </article>
    </div>
  )
}
