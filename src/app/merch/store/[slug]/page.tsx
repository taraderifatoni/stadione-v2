"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import type { ArtSpec } from "@/lib/merch/art/spec"
import { useParams, useRouter } from "next/navigation"
import { LOW_STOCK_THRESHOLD, SIZES, ZONES } from "@/lib/merch/catalog"
import { loginHref } from "@/lib/merch/login-redirect"
import { storeProductBuyState, storePublicUrl } from "@/lib/merch/status-labels"
import {
  api,
  postJson,
  fmtIdr,
  Alert,
  useNotice,
  NoticeView,
  useMe,
  NeedLogin,
  StateMessage,
  useLoginHref,
  KitPreview,
  SectionHead,
  Stepper,
  Pill,
} from "../../_ui"

interface PublicStoreDetail {
  id: string
  slug: string
  name: string
  description?: string | null
}

interface PublicStoreProduct {
  font?: number
  collar?: string
  sleeve?: string
  art?: ArtSpec | null
  id: string
  design_name?: string
  product?: string
  template?: number
  colors?: string[] | null
  price_idr: number
  stock: number
  preorder?: boolean
  eta_days?: number | null
  lead_days?: number | null
  eta_text?: string | null
  estimated_ship_date?: string | null
}

interface StoreDetailPayload {
  store: PublicStoreDetail
  products: PublicStoreProduct[]
}

export default function StoreDetailPage() {
  const params = useParams<{ slug: string }>()
  const raw = params?.slug
  const slug = Array.isArray(raw) ? raw[0] : String(raw || "")
  const router = useRouter()
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const loginUrl = useLoginHref()

  const [data, setData] = useState<StoreDetailPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [qty, setQty] = useState(1)
  const [size, setSize] = useState("L")
  const [zone, setZone] = useState("DIY")
  const [buying, setBuying] = useState("")
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const r = await api(`/api/merch/store?slug=${encodeURIComponent(slug)}`)
    if (!r.ok) setError(r.data?.error || "Toko tidak ditemukan")
    else setData(r.data)
    setLoading(false)
  }, [slug])
  useEffect(() => { load() }, [load])

  async function buy(product: PublicStoreProduct) {
    if (!me) {
      router.push(loginHref(`${window.location.pathname}${window.location.search}`))
      return
    }
    setBuying(product.id); setError("")
    try {
      const r = await postJson("/api/merch/quote", {
        kind: "store", storeSlug: slug, storeProductId: product.id, qty, size, zone,
      })
      if (!r.ok) { setError(r.data?.error || "Produk belum dapat dipesan saat ini"); return }
      const name = product.design_name || "Produk"
      show("ok", `${name} (${qty} pcs, ukuran ${size}) siap dipesan! Mengarahkan ke halaman pesanan…`)
      router.push(`/merch/checkout?quoteId=${r.data.quote.id}&from=store`)
    } finally { setBuying("") }
  }

  async function copyLink() {
    const url = storePublicUrl(slug, typeof window !== "undefined" ? window.location.origin : "")
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      show("ok", "Tautan toko berhasil disalin.")
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      show("info", `Salin tautan toko ini: ${url}`)
    }
  }

  async function shareStore(store: PublicStoreDetail) {
    const url = storePublicUrl(slug, typeof window !== "undefined" ? window.location.origin : "")
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: store.name,
          text: store.description || `Lihat koleksi resmi ${store.name} di Stadione Merch.`,
          url,
        })
        show("ok", "Tautan toko siap dibagikan.")
        return
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return
      }
    }
    await copyLink()
  }

  if (loading || meLoading) return <div className="m-wrap"><div className="m-empty">Memuat toko…</div></div>
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <StateMessage
          kind="error"
          title="Toko tidak ditemukan"
          message={error || "Toko yang kamu cari belum tayang atau tautannya sudah berubah."}
          actionHref="/merch/store"
          actionLabel="Lihat semua toko"
        />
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
          <p className="m-lead" style={{ fontSize: 14, margin: 0 }}>{store.description || "Toko resmi komunitas di Stadione Merch."}</p>
        </div>
        <div className="m-btn-row">
          <button type="button" className="m-btn m-btn-sm" onClick={copyLink}>
            {copied ? "Tautan tersalin" : "Salin tautan toko"}
          </button>
          <button type="button" className="m-btn m-btn-sm" onClick={() => shareStore(store)}>
            Bagikan
          </button>
          <Link href="/merch/store" className="m-btn m-btn-sm">Semua toko</Link>
        </div>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-card m-stack" style={{ marginBottom: 18 }}>
        <div className="m-panel-title" style={{ marginBottom: 0 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Atur pesananmu</h2>
          <span className="m-small m-muted">Harga total dan ongkir langsung terlihat sebelum kamu bayar</span>
        </div>
        <div className="m-field">
          <div className="m-label">Jumlah</div>
          <Stepper
            id="store-qty"
            value={qty}
            onChange={setQty}
            min={1}
            max={10000}
            step={1}
            format={n => `${n.toLocaleString("id-ID")} pcs`}
            ariaLabel="Jumlah pembelian"
            chips={[1, 2, 5, 12].map(q => ({ value: q, label: `${q} pcs` }))}
          />
        </div>
        <div className="m-form-grid">
          <div>
            <div className="m-label" style={{ marginBottom: 6 }}>Ukuran</div>
            <div className="m-chip-row">
              {SIZES.map(s => (
                <button
                  key={s}
                  type="button"
                  className="m-choice"
                  data-active={size === s}
                  onClick={() => setSize(s)}
                  aria-pressed={size === s}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="m-field">
            <label htmlFor="store-zone">Area pengiriman</label>
            <select id="store-zone" className="m-select" value={zone} onChange={e => setZone(e.target.value)}>
              {ZONES.map(z => <option key={z}>{z}</option>)}
            </select>
          </div>
        </div>
      </div>

      <SectionHead kicker="Koleksi toko" title={`${products.length} produk tersedia`} />
      {products.length === 0 ? (
        <StateMessage
          title="Belum ada produk tayang"
          message="Toko ini sedang menyiapkan koleksi terbarunya. Kunjungi toko resmi lain atau buat desain sendiri."
          actionHref="/merch/store"
          actionLabel="Lihat toko lain"
        />
      ) : (
        <div className="m-grid m-grid-products">
          {products.map(p => {
            const buyState = storeProductBuyState({
              stock: p.stock,
              preorder: p.preorder,
              qty,
              etaDays: p.eta_days ?? p.lead_days ?? null,
              etaText: p.eta_text ?? p.estimated_ship_date ?? null,
              lowStockThreshold: LOW_STOCK_THRESHOLD,
            })
            const isBusy = buying === p.id
            return (
              <div key={p.id} className="m-product-card">
                <div className="m-product-art">
                  <KitPreview spec={{
                    product: p.product || "Bola",
                    template: Number(p.template) || 0,
                    colors: Array.isArray(p.colors) && p.colors.length === 3 ? p.colors : ["#0a0a0a", "#ffffff", "#E5FF38"],
                    font: Number(p.font) || 0,
                    collar: p.collar || "Bulat",
                    sleeve: p.sleeve || "Pendek",
                    art: p.art || null,
                    name: "",
                    number: "",
                    position: 0,
                  }} />
                </div>
                <div className="m-product-body">
                  <div className="m-row-between" style={{ gap: 6 }}>
                    <strong>{p.design_name || "Koleksi resmi"}</strong>
                    <Pill tone={buyState.badgeTone}>{buyState.badgeLabel}</Pill>
                  </div>
                  <span className="m-small m-muted">{p.product}</span>
                  <div className="m-row-between">
                    <span className="m-price">{fmtIdr(p.price_idr)}</span>
                    {buyState.isPreorder && (
                      <span className="m-small m-muted">
                        {buyState.etaLabel || "Diproduksi sesuai pesanan"}
                      </span>
                    )}
                  </div>
                  {buyState.isOutOfStock ? (
                    <button type="button" className="m-btn m-btn-block" disabled>
                      Habis
                    </button>
                  ) : !me ? (
                    <Link href={loginUrl} className="m-btn m-btn-primary m-btn-block">
                      {buyState.isPreorder ? "Masuk untuk preorder" : "Masuk untuk beli"}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="m-btn m-btn-primary m-btn-block"
                      disabled={isBusy || buyState.disabled}
                      onClick={() => buy(p)}
                    >
                      {isBusy ? "Menyiapkan pesanan…" : buyState.buttonLabel}
                    </button>
                  )}
                  <span className="m-small m-muted">
                    {buyState.isOutOfStock
                      ? "Stok sedang kosong. Cek kembali nanti."
                      : `Perkiraan ${fmtIdr(Number(p.price_idr) * qty)} + ongkir`}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {!me && (
        <div style={{ marginTop: 20 }}>
          <NeedLogin title="Masuk untuk membeli dari toko resmi" />
        </div>
      )}
    </div>
  )
}
