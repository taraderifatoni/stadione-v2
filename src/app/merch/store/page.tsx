"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { PRODUCTS } from "@/lib/merch/catalog"
import {
  api, postJson, fmtIdr, NoticeView, useNotice, useMe, NeedLogin, StateMessage, SectionHead, StatePill,
} from "../_ui"

export default function StorePage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<any>({ stores: [], products: [], mine: { stores: [], products: [], designs: [] } })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")

  const [slug, setSlug] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [marginPct, setMarginPct] = useState(20)

  const [pStore, setPStore] = useState("")
  const [pDesign, setPDesign] = useState("")
  const [pBase, setPBase] = useState("")
  const [pPrice, setPPrice] = useState("")
  const [pStock, setPStock] = useState(0)
  const [pPreorder, setPPreorder] = useState(true)

  const load = useCallback(async () => {
    const r = await api("/api/merch/store")
    if (r.ok) setData(r.data)
    else setError(r.data?.error || "Gagal memuat toko")
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load, meLoading])

  async function act(body: Record<string, unknown>, okText: string, key = String(body.action || "act")) {
    setBusy(key); setError("")
    try {
      const r = await postJson("/api/merch/store", body)
      if (!r.ok) { setError(r.data?.error || "Aksi toko gagal"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function createStore(e: React.FormEvent) {
    e.preventDefault()
    const r = await act({
      action: "store_create", slug: slug.trim().toLowerCase(), name: name.trim(),
      description: description.trim(), margin_pct: marginPct,
    }, "Toko dibuat. Tambahkan produk lalu ajukan moderasi admin.", "create")
    if (r) { setSlug(""); setName(""); setDescription("") }
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault()
    const base = Number(String(pBase).replace(/[^0-9]/g, ""))
    const price = Number(String(pPrice).replace(/[^0-9]/g, ""))
    const r = await act({
      action: "product_create", storeId: pStore, designId: pDesign,
      base_cost_idr: base, price_idr: price, stock: pStock, preorder: pPreorder,
    }, "Produk ditambahkan dan menunggu moderasi admin.", "addprod")
    if (r) { setPDesign(""); setPBase(""); setPPrice(""); setPStock(0) }
  }

  if (loading || meLoading) return <div className="m-wrap"><div className="m-empty">Memuat toko…</div></div>

  const mine = data.mine || { stores: [], products: [], designs: [] }
  const storeProducts = (storeId: string) => (mine.products || []).filter((p: any) => p.store_id === storeId)

  return (
    <div className="m-wrap">
      <div className="m-kicker">Official Store</div>
      <h1 className="m-h2" style={{ margin: "6px 0 8px" }}>Toko resmi komunitas &amp; kreator</h1>
      <p className="m-lead" style={{ fontSize: 14 }}>
        Toko hanya tayang setelah lolos moderasi admin. Harga jual mengikuti harga dasar + margin; harga lengkap kamu lihat sebelum bayar.
      </p>
      <NoticeView notice={notice} />
      {error && (
        <div style={{ marginTop: 12 }}>
          <StateMessage
            kind="error"
            message={error}
            actionHref="/merch/studio/new"
            actionLabel="Mulai desain di Studio"
          />
        </div>
      )}

      <section className="m-section">
        <SectionHead kicker="Direktori" title="Toko tayang" desc={`${(data.stores || []).length} toko aktif`} />
        {(data.stores || []).length === 0 ? (
          <StateMessage
            message="Belum ada toko komunitas yang tayang saat ini. Kamu bisa mulai dari desain sendiri atau buka toko di bawah."
            actionHref="/merch/studio/new"
            actionLabel="Mulai desain di Studio"
          />
        ) : (
          <div className="m-grid m-grid-3">
            {(data.stores || []).map((s: any) => {
              const products = (data.products || []).filter((p: any) => p.store_id === s.id)
              return (
                <Link key={s.id} href={`/merch/store/${s.slug}`} className="m-card m-stack" style={{ gap: 8 }}>
                  <div className="m-row-between">
                    <strong>{s.name}</strong>
                    <span className="m-pill m-pill-lime">{products.length} produk</span>
                  </div>
                  <span className="m-small m-muted">{s.description || "Toko resmi komunitas Stadione."}</span>
                  <div className="m-row" style={{ gap: 6 }}>
                    {products.slice(0, 3).map((p: any) => (
                      <span key={p.id} className="m-pill">{fmtIdr(p.price_idr)}</span>
                    ))}
                  </div>
                  <span className="m-link">Kunjungi toko →</span>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      <section className="m-section">
        <SectionHead kicker="Kelola toko" title="Toko saya" desc="Buat toko, tambah produk dari desain tersimpan, lalu ajukan moderasi." />
        {!me ? (
          <NeedLogin title="Masuk untuk mengelola toko resmi" />
        ) : (
          <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
            <div className="m-stack">
              <form className="m-card m-stack" onSubmit={createStore}>
                <h2 className="m-h3" style={{ margin: 0 }}>Buat toko baru</h2>
                <div className="m-form-grid">
                  <div className="m-field">
                    <label htmlFor="store-slug">Slug toko (huruf kecil/angka/-)</label>
                    <input id="store-slug" className="m-input" required minLength={3} maxLength={48} pattern="[a-z0-9-]{3,48}" value={slug}
                      onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="jersey-komunitas" />
                  </div>
                  <div className="m-field">
                    <label htmlFor="store-name">Nama toko</label>
                    <input id="store-name" className="m-input" required maxLength={80} value={name} onChange={e => setName(e.target.value)} />
                  </div>
                </div>
                <div className="m-field">
                  <label htmlFor="store-desc">Deskripsi</label>
                  <textarea id="store-desc" className="m-textarea" maxLength={400} value={description} onChange={e => setDescription(e.target.value)} />
                </div>
                <div className="m-field">
                  <label htmlFor="store-margin">Margin target ({marginPct}%)</label>
                  <input id="store-margin" type="range" min={0} max={100} value={marginPct} onChange={e => setMarginPct(Number(e.target.value))} />
                </div>
                <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "create"}>{busy === "create" ? "Membuat…" : "Buat toko"}</button></div>
              </form>

              {(mine.stores || []).length > 0 && (
                <form className="m-card m-stack" onSubmit={addProduct}>
                  <h2 className="m-h3" style={{ margin: 0 }}>Tambah produk ke toko</h2>
                  <div className="m-field">
                    <label htmlFor="p-store">Toko</label>
                    <select id="p-store" className="m-select" required value={pStore} onChange={e => setPStore(e.target.value)}>
                      <option value="">— Pilih toko —</option>
                      {(mine.stores || []).map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.moderation})</option>)}
                    </select>
                  </div>
                  <div className="m-field">
                    <label htmlFor="p-design">Desain milik saya</label>
                    <select id="p-design" className="m-select" required value={pDesign} onChange={e => setPDesign(e.target.value)}>
                      <option value="">— Pilih desain —</option>
                      {(mine.designs || []).map((d: any) => <option key={d.id} value={d.id}>{d.name} · {d.product} · rev {d.revision}</option>)}
                    </select>
                    {(mine.designs || []).length === 0 && <span className="m-small m-muted">Belum ada desain. <Link href="/merch/studio/new" className="m-link">Buat di Studio</Link>.</span>}
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <label htmlFor="p-base">Biaya dasar (Rp)</label>
                      <input id="p-base" className="m-input" inputMode="numeric" required value={pBase} onChange={e => setPBase(e.target.value)} placeholder="89000" />
                    </div>
                    <div className="m-field">
                      <label htmlFor="p-price">Harga jual (Rp, ≥ biaya dasar)</label>
                      <input id="p-price" className="m-input" inputMode="numeric" required value={pPrice} onChange={e => setPPrice(e.target.value)} placeholder="119000" />
                    </div>
                  </div>
                  <div className="m-row">
                    <span className="m-label">Stok</span>
                    <button type="button" className="m-btn m-btn-sm" onClick={() => setPStock(s => Math.max(0, s - 1))}>−</button>
                    <span className="m-pill m-pill-lime">{pStock}</span>
                    <button type="button" className="m-btn m-btn-sm" onClick={() => setPStock(s => Math.min(1000000, s + 1))}>+</button>
                    <label className="m-check" style={{ display: "flex" }}>
                      <input type="checkbox" checked={pPreorder} onChange={e => setPPreorder(e.target.checked)} /> Preorder
                    </label>
                  </div>
                  <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "addprod"}>{busy === "addprod" ? "Menambah…" : "Tambah produk"}</button></div>
                </form>
              )}
            </div>

            <div className="m-stack">
              {(mine.stores || []).length === 0 && (
                <StateMessage
                  message="Kamu belum punya toko resmi. Isi formulir di sebelah untuk mulai buka toko."
                  actionHref="/merch/studio/new"
                  actionLabel="Buat desain dulu"
                />
              )}
              {(mine.stores || []).map((s: any) => {
                const prods = storeProducts(s.id)
                return (
                  <div key={s.id} className="m-card m-stack">
                    <div className="m-panel-title" style={{ marginBottom: 0 }}>
                      <div>
                        <h2 className="m-h3" style={{ margin: 0 }}>{s.name}</h2>
                        <span className="m-small m-muted m-mono">/merch/store/{s.slug}</span>
                      </div>
                      <div className="m-row" style={{ gap: 6 }}>
                        {s.published ? <span className="m-pill m-pill-ok">Tayang</span> : <span className="m-pill">Draf</span>}
                        <StatePill state={s.moderation} />
                      </div>
                    </div>
                    <div className="m-btn-row">
                      {s.moderation !== "approved" ? (
                        <button type="button" className="m-btn m-btn-primary m-btn-sm" disabled={busy === "submit:" + s.id}
                          onClick={() => act({ action: "store_submit", storeId: s.id }, "Toko diajukan untuk moderasi admin.", "submit:" + s.id)}>
                          {busy === "submit:" + s.id ? "Mengajukan…" : "Ajukan moderasi"}
                        </button>
                      ) : (
                        <button type="button" className="m-btn m-btn-sm" disabled={busy === "pub:" + s.id}
                          onClick={() => act({ action: "store_publish", storeId: s.id, published: !s.published }, s.published ? "Toko disembunyikan." : "Toko ditayangkan.", "pub:" + s.id)}>
                          {s.published ? "Sembunyikan" : "Tayangkan"}
                        </button>
                      )}
                      {s.moderation === "approved" && <Link href={`/merch/store/${s.slug}`} className="m-btn m-btn-sm">Lihat toko</Link>}
                    </div>
                    {prods.length === 0 ? (
                      <StateMessage
                        message="Belum ada produk di toko ini. Tambahkan produk dari desain yang sudah kamu simpan."
                        actionHref="/merch/studio/new"
                        actionLabel="Buat desain baru"
                      />
                    ) : (
                      <div className="m-table-wrap">
                        <table className="m-table">
                          <thead><tr><th>Desain</th><th>Harga</th><th>Stok</th><th>Moderasi</th><th>Status</th></tr></thead>
                          <tbody>
                            {prods.map((p: any) => (
                              <tr key={p.id}>
                                <td>{p.design_id.slice(0, 8)}…</td>
                                <td>{fmtIdr(p.price_idr)}<div className="m-small m-muted">dasar {fmtIdr(p.base_cost_idr)}</div></td>
                                <td>{p.stock} {p.preorder ? "(preorder)" : ""}</td>
                                <td><StatePill state={p.moderation} /></td>
                                <td>
                                  <button type="button" className="m-btn m-btn-sm" disabled={busy === "toggle:" + p.id}
                                    onClick={() => act({ action: "product_update", storeId: s.id, storeProductId: p.id, active: !p.active }, p.active ? "Produk dinonaktifkan." : "Produk diaktifkan.", "toggle:" + p.id)}>
                                    {p.active ? "Nonaktifkan" : "Aktifkan"}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
