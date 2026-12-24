"use client"

import { useState } from "react"
import Link from "next/link"
import { BRANCHES, type Branch, type Style } from "@/lib/merch/art/catalog"
import { CollectionFilter, DesignThumb, useCollection } from "../_koleksi"

export function Collection({ initialBranch, initialStyle }: { initialBranch: Branch | null; initialStyle: Style | null }) {
  const [branch, setBranch] = useState(initialBranch)
  const [style, setStyle] = useState(initialStyle)
  const list = useCollection({ branch, style, step: 24 })

  function apply(b: Branch | null, s: Style | null) {
    setBranch(b)
    setStyle(s)
    // Alamat ikut berubah supaya pilihan bisa dibagikan, tanpa memuat ulang halaman.
    const q = new URLSearchParams({ ...(b ? { cabang: b } : {}), ...(s ? { gaya: s } : {}) }).toString()
    window.history.replaceState(null, "", `/merch/templates${q ? `?${q}` : ""}`)
  }

  return (
    <div className="m-wrap">
      <h1 className="m-h2">Koleksi desain</h1>
      <p className="m-muted kl-intro">Pilih satu, lalu ubah warna, nama, dan logonya di studio.</p>
      <CollectionFilter branch={branch} style={style} onBranch={b => apply(b, style)} onStyle={s => apply(branch, s)} />
      <p className="st-hint" role="status">{list.total} desain{branch ? ` ${BRANCHES.find(b => b.id === branch)?.label.toLowerCase()}` : ""}</p>
      <div className="kl-grid">
        {list.items.map((d, i) => (
          <Link key={d.code} href={`/merch/studio/new?design=${d.code}`} className="kl-card" prefetch={false}>
            <DesignThumb design={d} eager={i < 4} />
            <strong>{d.name}</strong>
          </Link>
        ))}
      </div>
      {!list.total && <div className="m-empty">Belum ada desain dengan pilihan ini. Coba gaya lain.</div>}
      {list.left > 0 && (
        <div className="kl-more"><button type="button" className="m-btn m-btn-lg" onClick={list.showMore}>Tampilkan lagi ({list.left})</button></div>
      )}
    </div>
  )
}
