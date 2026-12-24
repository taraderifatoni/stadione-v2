"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { PRODUCTS, MOTIF_NAMES, PALETTES, estimateUnitIdr } from "@/lib/merch/catalog"
import { KitPreview, fmtIdr, paletteOf } from "../_ui"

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
      <div className="m-section-head">
        <div>
          <div className="m-kicker">Koleksi motif</div>
          <h1 className="m-h2" style={{ marginTop: 6 }}>30 motif Stadione</h1>
          <p>Pilih kategori, palet, lalu motif. Semua pilihan visual — tanpa mengetik. Motif diterapkan ke panel depan dan belakang.</p>
        </div>
        <Link href={`/merch/studio/new?product=${encodeURIComponent(product)}&palette=${palette}`} className="m-btn m-btn-primary">
          Lanjut ke Studio
        </Link>
      </div>

      <div className="m-card m-stack" style={{ marginBottom: 20 }}>
        <div>
          <div className="m-label" style={{ marginBottom: 8 }}>Kategori produk</div>
          <div className="m-btn-row m-cat-row">
            {PRODUCTS.map(p => (
              <button
                key={p}
                type="button"
                className="m-choice m-chip-pill"
                data-active={product === p}
                onClick={() => setProduct(p)}
                aria-pressed={product === p}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="m-label" style={{ marginBottom: 8 }}>Palet warna ({palette + 1}/10)</div>
          <div className="m-row m-palette-row" style={{ gap: 8 }}>
            {PALETTES.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Palet ${i + 1}`}
                aria-pressed={palette === i}
                className="m-swatch m-swatch-btn"
                onClick={() => setPalette(i)}
                style={{ height: 30, padding: 0, cursor: "pointer", outline: palette === i ? "2px solid var(--ink)" : "none", outlineOffset: 2 }}
              >
                {(p as readonly string[]).map((c, j) => <span key={j} style={{ background: c }} />)}
              </button>
            ))}
          </div>
        </div>
        <div className="m-row-between m-tpl-filter">
          <div className="m-btn-row m-tpl-toggle">
            <button
              type="button"
              className="m-choice m-chip-pill"
              data-active={onlyBase}
              aria-pressed={onlyBase}
              onClick={() => setOnlyBase(true)}
            >
              15 pola dasar
            </button>
            <button
              type="button"
              className="m-choice m-chip-pill"
              data-active={!onlyBase}
              aria-pressed={!onlyBase}
              onClick={() => setOnlyBase(false)}
            >
              Semua 30 motif
            </button>
          </div>
          <span className="m-pill">
            Estimasi {product}: {fmtIdr(estimateUnitIdr({ product, qty: 12 }))}/pcs untuk 12 pcs
          </span>
        </div>
      </div>

      {onlyBase && (
        <p className="m-small m-muted" style={{ marginTop: -8, marginBottom: 16 }}>
          Motif 16–30 adalah varian transformasi dari pola dasar: menerapkan palet gradasi, arang vertikal, atau pola garis diagonal.
        </p>
      )}

      <div className="m-grid m-grid-templates">
        {indices.map(i => (
          <article key={i} className="m-tpl-card">
            <div className="m-choice-art" style={{ marginBottom: 0 }}>
              <KitPreview spec={{ product, template: i, colors: paletteOf(palette), font: i % 4, collar: "Bulat", sleeve: "Pendek" }} />
            </div>
            <div className="m-row-between m-tpl-foot" style={{ marginTop: "auto" }}>
              <div>
                <strong className="m-tpl-name">{MOTIF_NAMES[i]}</strong>
                <span className="m-small m-muted m-tpl-num">Motif {String(i + 1).padStart(2, "0")}</span>
              </div>
              <Link
                href={`/merch/studio/new?product=${encodeURIComponent(product)}&template=${i}&palette=${palette}`}
                className="m-btn m-btn-ink m-btn-sm"
                aria-label={`Pakai motif ${MOTIF_NAMES[i]}`}
              >
                Pakai
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
