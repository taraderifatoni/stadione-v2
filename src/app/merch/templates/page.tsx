"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { PRODUCTS, MOTIF_NAMES, PALETTES, estimateUnitIdr } from "@/lib/merch/catalog"
import { KitPreview, fmtIdr, paletteOf, SectionHead } from "../_ui"

export default function TemplatesPage() {
  const [product, setProduct] = useState("Bola")
  const [palette, setPalette] = useState(0)
  const [onlyBase, setOnlyBase] = useState(true)

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    const p = sp.get("product")
    if (p && (PRODUCTS as readonly string[]).includes(p)) setProduct(p)
    const pal = sp.get("palette")
    if (pal && /^\d+$/.test(pal)) setPalette(Math.min(PALETTES.length - 1, Number(pal)))
  }, [])

  const indices = Array.from({ length: 30 }, (_, i) => i).filter(i => onlyBase ? i < 15 : true)

  return (
    <div className="m-wrap">
      <SectionHead
        kicker="Koleksi motif"
        title="30 motif Stadione"
        desc="Pilih kategori, palet, lalu motif. Semua pilihan visual — tanpa mengetik. Motif diterapkan ke panel depan dan belakang."
        action={<Link href={`/merch/studio/new?product=${encodeURIComponent(product)}&palette=${palette}`} className="m-btn m-btn-primary">Lanjut ke Studio</Link>}
      />

      <div className="m-card m-stack" style={{ marginBottom: 18 }}>
        <div>
          <div className="m-label" style={{ marginBottom: 8 }}>Kategori produk</div>
          <div className="m-btn-row m-cat-row">
            {PRODUCTS.map(p => (
              <button key={p} type="button" className="m-choice" data-active={product === p} style={{ width: "auto", padding: "8px 13px", flexDirection: "row" }}
                onClick={() => setProduct(p)} aria-pressed={product === p}>{p}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="m-label" style={{ marginBottom: 8 }}>Palet warna ({palette + 1}/10)</div>
          <div className="m-row m-palette-row" style={{ gap: 8 }}>
            {PALETTES.map((p, i) => (
              <button key={i} type="button" aria-label={`Palet ${i + 1}`} aria-pressed={palette === i} className="m-swatch m-swatch-btn"
                onClick={() => setPalette(i)}
                style={{ height: 30, padding: 0, cursor: "pointer", outline: palette === i ? "2px solid var(--m-lime)" : "none", outlineOffset: 2 }}>
                {(p as readonly string[]).map((c, j) => <span key={j} style={{ background: c }} />)}
              </button>
            ))}
          </div>
        </div>
        <div className="m-row-between m-tpl-filter">
          <div className="m-btn-row m-tpl-toggle">
            <button type="button" className="m-choice" data-active={onlyBase} style={{ width: "auto", padding: "8px 13px", flexDirection: "row" }} onClick={() => setOnlyBase(true)}>15 pola dasar</button>
            <button type="button" className="m-choice" data-active={!onlyBase} style={{ width: "auto", padding: "8px 13px", flexDirection: "row" }} onClick={() => setOnlyBase(false)}>Semua 30 motif</button>
          </div>
          <span className="m-pill m-pill-lime">Estimasi {product}: {fmtIdr(estimateUnitIdr({ product, qty: 12 }))}/pcs untuk 12 pcs</span>
        </div>
      </div>

      {onlyBase && (
        <p className="m-small m-muted" style={{ marginTop: -6, marginBottom: 14 }}>
          Motif 16–30 adalah varian transformasi dari pola dasar: menerapkan palet gradasi, arang vertikal, atau pola garis diagonal.
        </p>
      )}

      <div className="m-grid m-grid-templates">
        {indices.map(i => (
          <div key={i} className="m-card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="m-choice-art" style={{ marginBottom: 0 }}>
              <KitPreview spec={{ product, template: i, colors: paletteOf(palette), font: i % 4, collar: "Bulat", sleeve: "Pendek" }} />
            </div>
            <div className="m-row-between m-tpl-foot">
              <div>
                <strong className="m-small" style={{ display: "block" }}>{MOTIF_NAMES[i]}</strong>
                <span className="m-small m-muted m-tpl-num">Motif {String(i + 1).padStart(2, "0")}</span>
              </div>
              <Link
                href={`/merch/studio/new?product=${encodeURIComponent(product)}&template=${i}&palette=${palette}`}
                className="m-btn m-btn-primary m-btn-sm"
                aria-label={`Pakai motif ${MOTIF_NAMES[i]}`}
              >Pakai</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
