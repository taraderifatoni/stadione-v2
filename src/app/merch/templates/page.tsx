import type { Metadata } from "next"
import { BRANCHES, STYLES } from "@/lib/merch/art/catalog"
import { Collection } from "./_collection"

export const metadata: Metadata = {
  title: "Koleksi 200 Desain Jersey | Stadione Merch",
  description: "Desain jersey sepak bola, padel, lari, dan esports. Ganti warna, nama, dan logo sendiri lalu pesan untuk timmu.",
}

export default async function CollectionPage({ searchParams }: { searchParams: Promise<{ cabang?: string | string[]; gaya?: string | string[] }> }) {
  const q = await searchParams
  const branch = BRANCHES.find(b => b.id === q.cabang)?.id ?? null
  const style = STYLES.find(s => s.id === q.gaya)?.id ?? null
  return <Collection key={`${branch}|${style}`} initialBranch={branch} initialStyle={style} />
}
