"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { SIZES, ZONES } from "@/lib/merch/catalog"
import {
  api, postJson, fmtIdr, Alert, useNotice, NoticeView, useMe, LoginPrompt, KitPreview, SectionHead,
} from "../../_ui"

export default function StoreDetailPage() {
  const params = useParams<{ slug: string }>()
  const raw = params?.slug
  const slug = Array.isArray(raw) ? raw[0] : String(raw || "")
  const router = useRouter()
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()

  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [qty, setQty] = useState(1)
  const [size, setSize] = useState("L")
  const [zone, setZone] = useState("DIY")
  const [buying, setBuying] = useState("")

  const load = useCallback(async () => {
    const r = await api(`/api/merch/store?slug=${encodeURIComponent(slug)}`)
    if (!r.ok) setError(r.data?.error || "Toko tidak ditemukan")
    else setData(r.data)
    setLoading(false)
  }, [slug])
  useEffect(() => { load() }, [load])

  async function buy(productId: string) {
    if (!me) { router.push("/login?redirect=/merch"); return }
    setBuying(productId); setError("")
    try {
      const r = await postJson("/api/merch/quote", {
        kind: "store", storeSlug: slug, storeProductId: productId, qty, size, zone,
      })
      if (!r.ok) { setError(r.data?.error || "Produk belum dapat dipesan"); return }
      show("ok", "Penawaran toko resmi dibuat. Mengarahkan ke checkout…")
      router.push(`/merch/checkout?quoteId=${r.data.quote.id}`)
    } finally { setBuying("") }
  }

  if (loading || meLoading) return <div className="m-wrap"><div className="m-empty">Memuat toko…</div></div>
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <Alert kind="error">{error || "Toko tidak ditemukan"}</Alert>
        <div style={{ marginTop: 12 }}><Link href="/merch/store" className="m-btn">Kembali ke direktori toko</Link></div>
      </div>
    )
  }

  const store = data.store
  const products = data.products || []

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 16 }}>
        <div>
          <div className="m-kicker">Toko resmi</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>{store.name}</h1>
          <p className="m-lead" style={{ fontSize: 14, margin: 0 }}>{store.description || "Toko resmi komunitas Stadione."}</p>
          <span className="m-small m-muted m-mono">/merch/store/{store.slug}</span>
        </div>
        <Link href="/merch/store" className="m-btn">Semua toko</Link>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-card m-stack" style={{ marginBottom: 18 }}>
        <div className="m-panel-title" style={{ marginBottom: 0 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Pilihan pembelian</h2>
          <span className="m-small m-muted">Harga &amp; kapasitas diverifikasi server saat checkout</span>
        </div>
        <div className="m-row" style={{ gap: 10 }}>
          <span className="m-label">Jumlah</span>
          <button type="button" className="m-btn m-btn-sm" aria-label="Kurangi jumlah" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
          <span className="m-pill m-pill-lime">{qty} pcs</span>
          <button type="button" className="m-btn m-btn-sm" aria-label="Tambah jumlah" onClick={() => setQty(q => Math.min(10000, q + 1))}>+</button>
          {[1, 2, 5, 12].map(q => (
            <button key={q} type="button" className="m-choice" data-active={qty === q} style={{ width: "auto", padding: "6px 11px", flexDirection: "row" }} onClick={() => setQty(q)}>{q} pcs</button>
          ))}
        </div>
        <div className="m-form-grid">
          <div>
            <div className="m-label" style={{ marginBottom: 6 }}>Ukuran</div>
            <div className="m-btn-row">
              {SIZES.map(s => (
                <button key={s} type="button" className="m-choice" data-active={size === s} style={{ width: "auto", padding: "7px 12px", flexDirection: "row" }} onClick={() => setSize(s)} aria-pressed={size === s}>{s}</button>
              ))}
            </div>
          </div>
          <div className="m-field">
            <label htmlFor="store-zone">Zona pengiriman</label>
            <select id="store-zone" className="m-select" value={zone} onChange={e => setZone(e.target.value)}>
              {ZONES.map(z => <option key={z}>{z}</option>)}
            </select>
          </div>
        </div>
        {!me && <Alert kind="info">Masuk dengan akun terverifikasi untuk memesan dari toko resmi.</Alert>}
      </div>

      <SectionHead kicker="Katalog toko" title={`${products.length} produk tayang`} />
      {products.length === 0 ? (
        <div className="m-empty">Toko ini belum memiliki produk yang tayang.</div>
      ) : (
        <div className="m-grid m-grid-products">
          {products.map((p: any) => (
            <div key={p.id} className="m-product-card">
              <div className="m-product-art">
                <KitPreview spec={{
                  product: p.product, template: Number(p.template) || 0,
                  colors: Array.isArray(p.colors) && p.colors.length === 3 ? p.colors : ["#0a0a0a", "#ffffff", "#E5FF38"],
                  font: 0, collar: "Bulat", sleeve: "Pendek", name: "", number: "", position: 0,
                }} />
              </div>
              <div className="m-product-body">
                <strong>{p.design_name || "Desain"}</strong>
                <span className="m-small m-muted">{p.product}</span>
                <div className="m-row-between">
                  <span className="m-price">{fmtIdr(p.price_idr)}</span>
                  <span className="m-small m-muted">{p.preorder ? "Preorder" : `Stok ${p.stock}`}</span>
                </div>
                {!me ? (
                  <Link href="/login?redirect=/merch" className="m-btn m-btn-primary m-btn-block">Masuk untuk beli</Link>
                ) : (
                  <button type="button" className="m-btn m-btn-primary m-btn-block" disabled={buying === p.id || (!p.preorder && p.stock < qty)}
                    onClick={() => buy(p.id)}>
                    {buying === p.id ? "Menghitung…" : !p.preorder && p.stock < qty ? `Stok tinggal ${p.stock}` : `Beli ${qty} pcs`}
                  </button>
                )}
                <span className="m-small m-muted">Estimasi {fmtIdr(Number(p.price_idr) * qty)} + ongkir</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!me && (
        <div style={{ marginTop: 20 }}>
          <LoginPrompt text="Masuk untuk membeli dari toko resmi" />
        </div>
      )}
    </div>
  )
}
