"use client"

import { useState } from "react"
import { BRANCHES, designThumb, filterCollection, STYLES, type Branch, type CollectionDesign, type Style } from "@/lib/merch/art/catalog"

/** Gambar kecil statis; motif asli baru digambar saat dibuka di studio. */
export function DesignThumb({ design, eager = false }: { design: CollectionDesign; eager?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={designThumb(design.code)} alt={`Jersey ${design.name}`} width={330} height={334} loading={eager ? "eager" : "lazy"} decoding="async" />
}

export function CollectionFilter({ branch, style, onBranch, onStyle }: {
  branch: Branch | null
  style: Style | null
  onBranch: (b: Branch | null) => void
  onStyle: (s: Style | null) => void
}) {
  return (
    <div className="kl-filter">
      <div className="kl-chips" role="group" aria-label="Cabang olahraga">
        <button type="button" aria-pressed={!branch} onClick={() => onBranch(null)}>Semua</button>
        {BRANCHES.map(b => (
          <button key={b.id} type="button" aria-pressed={branch === b.id} onClick={() => onBranch(b.id)}>{b.label}</button>
        ))}
      </div>
      <div className="kl-chips kl-chips-sm" role="group" aria-label="Gaya desain">
        {STYLES.map(s => (
          <button key={s.id} type="button" aria-pressed={style === s.id} onClick={() => onStyle(style === s.id ? null : s.id)}>{s.label}</button>
        ))}
      </div>
    </div>
  )
}

/** Daftar bertahap: hanya `step` desain pertama yang dipasang, sisanya lewat tombol. */
export function useCollection(input: { branch: Branch | null; style: Style | null; step: number }) {
  const key = `${input.branch}|${input.style}`
  const [more, setMore] = useState({ key, count: input.step })
  const count = more.key === key ? more.count : input.step
  const all = filterCollection(input)
  return {
    items: all.slice(0, count), total: all.length, left: Math.max(0, all.length - count),
    showMore: () => setMore({ key, count: count + input.step }),
  }
}
