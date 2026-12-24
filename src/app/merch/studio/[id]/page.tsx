"use client"

import { Suspense, useEffect, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { isArtProduct } from "@/lib/merch/art/spec"
import { api, NeedLogin, StateMessage } from "../../_ui"
import { Studio } from "./_studio"
import LegacyStudio from "./_legacy"

const Loading = () => <div className="m-wrap"><div className="m-empty">Memuat studio…</div></div>

/**
 * Desain lama, hoodie, tote bag, topi, dan tautan motif 0-29 tetap dibuka di studio lama.
 * Selain itu memakai studio baru.
 */
function StudioSwitch() {
  const params = useParams<{ id: string }>()
  const id = String(params?.id || "new")
  const query = useSearchParams()
  const isNew = id === "new"
  const [saved, setSaved] = useState<{ design: any; order: any; error: string; status: number } | null>(null)

  useEffect(() => {
    if (isNew) return
    let cancelled = false
    ;(async () => {
      const r = await api(`/api/merch/designs/${id}`)
      const design = r.ok ? r.data.design : null
      const w = design?.art ? await api(`/api/merch/waitlist?designId=${id}`) : null
      if (!cancelled) setSaved({ design, order: w?.ok ? w.data.entry : null, error: r.data?.error || "", status: r.status })
    })()
    return () => { cancelled = true }
  }, [id, isNew])

  if (isNew) {
    const product = query.get("product")
    const legacy = (product && !isArtProduct(product)) || query.has("template") || query.has("look") || query.get("view") === "3d"
    if (legacy) return <LegacyStudio key={query.toString()} />
    return (
      <Studio
        key={`${query.get("design")}|${product}`}
        initialDesign={query.get("design")}
        initialProduct={product}
        resume={query.get("draft") === "1"}
      />
    )
  }
  if (!saved) return <Loading />
  if (!saved.design) {
    return (
      <div className="m-wrap m-wrap-narrow">
        {saved.status === 401
          ? <NeedLogin title="Masuk untuk membuka desain" />
          : <StateMessage kind="error" title="Desain tidak bisa dibuka" message={saved.error || "Desain tidak ditemukan"} actionHref="/merch/studio/new" actionLabel="Buat desain baru" />}
      </div>
    )
  }
  return saved.design.art ? <Studio key={id} saved={saved.design} savedOrder={saved.order} /> : <LegacyStudio key={id} />
}

export default function StudioPage() {
  return <Suspense fallback={<Loading />}><StudioSwitch /></Suspense>
}
