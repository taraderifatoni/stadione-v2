import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

export type PublicArticle = {
  id: string
  title: string
  slug: string
  excerpt: string | null
  body: string | null
  category: string | null
  assets: Array<{ url?: string; image_url?: string; credit?: string }> | null
  published_at: string | null
}

export type ArticleBlock =
  | { type: "heading" | "paragraph"; text: string }
  | { type: "instagram"; url: string; embedUrl: string }
  | { type: "sources"; items: { label: string; url: string }[] }
  | { type: "table"; caption: string; header: string[]; rows: string[][] }

const articleFields = "id,title,slug,excerpt,body,category,assets,published_at"

export async function getPublishedArticles(limit = 20) {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("stadione_content_items")
    .select(articleFields)
    .eq("kind", "ARTICLE")
    .eq("status", "PUBLISHED")
    .not("slug", "is", null)
    .order("published_at", { ascending: false })
    .limit(limit)

  if (error) throw new Error("Berita belum dapat dimuat.")
  return (data || []) as PublicArticle[]
}

export const NEWS_PAGE_SIZE = 24

export async function getPublishedArticlesPage(page: number, size = NEWS_PAGE_SIZE, category?: string) {
  const admin = createAdminClient()
  const from = (Math.max(1, page) - 1) * size
  let query = admin
    .from("stadione_content_items")
    .select(articleFields, { count: "exact" })
    .eq("kind", "ARTICLE")
    .eq("status", "PUBLISHED")
    .not("slug", "is", null)
  if (category) query = query.eq("category", category)
  const { data, error, count } = await query
    .order("published_at", { ascending: false })
    .range(from, from + size - 1)

  if (error) throw new Error("Berita belum dapat dimuat.")
  return { items: (data || []) as unknown as PublicArticle[], total: count || 0, pages: Math.max(1, Math.ceil((count || 0) / size)) }
}

export async function getPublishedArticle(slug: string) {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("stadione_content_items")
    .select(articleFields)
    .eq("kind", "ARTICLE")
    .eq("status", "PUBLISHED")
    .eq("slug", slug)
    .maybeSingle()

  if (error) throw new Error("Berita belum dapat dimuat.")
  return data as PublicArticle | null
}

export function articleImage(article: Pick<PublicArticle, "assets">) {
  const first = Array.isArray(article.assets) ? article.assets[0] : null
  const url = first?.url || first?.image_url || ""
  return /^https:\/\//.test(url) ? url : null
}

export function formatNewsDate(value: string | null) {
  if (!value) return ""
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value))
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
}

function plainText(value: string) {
  return decodeEntities(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim())
}

export function instagramEmbed(url: string) {
  const match = url.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/i)
  return match ? `https://www.instagram.com/p/${match[1]}/embed/captioned/` : null
}

export function articleBlocks(body: string | null): ArticleBlock[] {
  if (!body) return []
  const safe = body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "")
  const blocks: ArticleBlock[] = []
  const pattern = /<(h[2-4]|p)\b[^>]*>([\s\S]*?)<\/\1>|<ul\b[^>]*>([\s\S]*?)<\/ul>|<table\b[^>]*>([\s\S]*?)<\/table>|<instagram-reel\b[^>]*\burl=["']([^"']+)["'][^>]*\/?\s*>/gi
  for (const match of safe.matchAll(pattern)) {
    if (match[3] !== undefined) {
      const items = [...match[3].matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
        .map((m) => ({ url: decodeEntities(m[1]), label: plainText(m[2]) }))
        .filter((i) => /^https:\/\//.test(i.url) && i.label)
      if (items.length) blocks.push({ type: "sources", items })
      continue
    }
    if (match[4] !== undefined) {
      const cells = (row: string, tag: string) => [...row.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi"))].map((c) => plainText(c[1]))
      const header = cells(match[4].match(/<thead\b[\s\S]*?<\/thead>/i)?.[0] || "", "th")
      const rows = [...(match[4].match(/<tbody\b[\s\S]*?<\/tbody>/i)?.[0] || "").matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => cells(r[1], "td")).filter((r) => r.length)
      if (header.length && rows.length) blocks.push({ type: "table", caption: plainText(match[4].match(/<caption[^>]*>([\s\S]*?)<\/caption>/i)?.[1] || ""), header, rows })
      continue
    }
    if (match[5]) {
      const url = decodeEntities(match[5])
      const embedUrl = instagramEmbed(url)
      if (embedUrl) blocks.push({ type: "instagram", url, embedUrl })
      continue
    }
    const text = plainText(match[2] || "")
    if (text) blocks.push({ type: match[1].toLowerCase().startsWith("h") ? "heading" : "paragraph", text })
  }
  if (blocks.length) return blocks
  return safe.split(/\n{2,}/).map(plainText).filter(Boolean).map((text) => ({ type: "paragraph" as const, text }))
}


export async function getPublishedReel(articleId: string): Promise<ArticleBlock | null> {
  const {data,error} = await createAdminClient().from("stadione_content_items")
    .select("external_url,external_post_id,editorial_meta").eq("parent_id",articleId)
    .eq("kind","SOCIAL").eq("format","REEL").eq("status","PUBLISHED")
    .order("published_at",{ascending:false}).limit(1).maybeSingle();
  if(error || !data || data.editorial_meta?.cms_deleted_at) return null;
  let url = data.external_url;
  if(!url && /^\d+$/.test(data.external_post_id || "") && process.env.META_ACCESS_TOKEN) {
    try {
      const res = await fetch("https://graph.facebook.com/v25.0/"+data.external_post_id+"?fields=id,permalink",
        {headers:{Authorization:"Bearer "+process.env.META_ACCESS_TOKEN},next:{revalidate:300},signal:AbortSignal.timeout(6000)});
      const media = await res.json();
      if(res.ok && media.id===data.external_post_id) url=media.permalink;
    } catch { return null; }
  }
  const embedUrl=typeof url==="string"?instagramEmbed(url):null;
  return embedUrl ? {type:"instagram",url,embedUrl} : null;
}

export function blocksWithReel(blocks: ArticleBlock[], reel: ArticleBlock | null) {
  if(!reel || blocks.some(x=>x.type==="instagram")) return blocks;
  const paragraphs=blocks.filter(x=>x.type==="paragraph").length;
  let seen=0,index=blocks.length;
  for(let i=0;i<blocks.length;i++) if(blocks[i].type==="paragraph" && ++seen>=Math.max(1,Math.ceil(paragraphs/2))) {index=i+1;break;}
  return [...blocks.slice(0,index),reel,...blocks.slice(index)];
}

const relatedEntities=["persib","persija","persebaya","pss sleman","timnas","arsenal","manchester united","chelsea","manchester city","liverpool","juventus","inter milan","as roma","real madrid","barcelona","psg","bayern","ajax","suporter","padel","bulutangkis","motogp"];
export function relatedArticles(article: PublicArticle, candidates: PublicArticle[], limit=3) {
  const text=(article.title+" "+(article.excerpt||"")+" "+(article.body||"")).toLowerCase();
  const topics=relatedEntities.filter(t=>text.includes(t));
  return candidates.filter(x=>x.id!==article.id && x.slug).map((x,i)=>({x,i,score:
    topics.filter(t=>(x.title+" "+(x.excerpt||"")+" "+(x.body||"")).toLowerCase().includes(t)).length*10+
    (x.category===article.category?3:0)})).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,limit).map(x=>x.x);
}


/** Kategori terbanyak dari artikel terbit, untuk saringan di daftar berita. */
export async function getArticleCategories(limit = 5): Promise<string[]> {
  const admin = createAdminClient()
  const { data } = await admin
    .from("stadione_content_items")
    .select("category")
    .eq("kind", "ARTICLE")
    .eq("status", "PUBLISHED")
    .not("slug", "is", null)
    .not("category", "is", null)
    .order("published_at", { ascending: false })
    .limit(300)
  const counts = new Map<string, number>()
  for (const row of (data || []) as { category: string | null }[]) {
    const c = (row.category || "").trim()
    if (c) counts.set(c, (counts.get(c) || 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([c]) => c)
}

/** Perkiraan menit baca (200 kata per menit), minimal 1. */
export function readMinutes(body: string | null): number {
  const words = articleBlocks(body)
    .map((b) => (b.type === "paragraph" || b.type === "heading" ? b.text : ""))
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length
  return Math.max(1, Math.round(words / 200))
}

export type ArticleCta = { title: string; text: string; label: string; href: string }

/** Satu ajakan yang sesuai: artikel tentang jersey mengajak membuat jersey, lainnya mengajak booking lapangan. */
export function articleCta(article: Pick<PublicArticle, "title" | "excerpt" | "category">): ArticleCta {
  const text = `${article.title} ${article.excerpt || ""} ${article.category || ""}`.toLowerCase()
  if (/\b(jersey|jersi|seragam|kostum|merch|kaos tim)\b/.test(text)) {
    return { title: "Terinspirasi? Buat jersey timmu", text: "Desain sendiri warna, motif, nama dan nomor. Dikirim ke rumah.", label: "Buat jersey", href: "/merch" }
  }
  return { title: "Habis baca, ayo main", text: "Cari lapangan terdekat dan booking dalam 3 ketukan.", label: "Cari lapangan", href: "/booking" }
}
