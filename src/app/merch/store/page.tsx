"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { priceWithMargin, roundToStep, sanitizeSlug, slugify } from "@/lib/merch/form-helpers"
import {
  stateLabel,
  storeModerationSummary,
  storePreviewSeed,
  storeProductBuyState,
  storePublicUrl,
} from "@/lib/merch/status-labels"
import {
  api,
  postJson,
  fmtIdr,
  basePriceOf,
  paletteOf,
  NoticeView,
  useNotice,
  useMe,
  NeedLogin,
  StateMessage,
  SectionHead,
  StatePill,
  StatusSteps,
  Stepper,
  KitPreview,
  Pill,
} from "../_ui"

interface StoreItem {
  id: string
  slug: string
  name: string
  description?: string | null
  margin_pct?: number
  moderation?: string
  published?: boolean
  rejection_reason?: string | null
  moderation_note?: string | null
  note?: string | null
}

interface StoreProductItem {
  id: string
  store_id: string
  design_id: string
  price_idr: number
  base_cost_idr: number
  stock: number
  preorder?: boolean
  active?: boolean
  moderation?: string
  product?: string
  template?: number
  colors?: string[] | null
}

interface DesignItem {
  id: string
  name: string
  product?: string
  revision?: number
}

interface StorePayload {
  stores: StoreItem[]
  products: StoreProductItem[]
  mine?: {
    stores: StoreItem[]
    products: StoreProductItem[]
    designs: DesignItem[]
  }
}

export default function StorePage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<StorePayload>({ stores: [], products: [], mine: { stores: [], products: [], designs: [] } })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")
  const [copiedId, setCopiedId] = useState("")

  const [name, setName] = useState("")
  const [customSlug, setCustomSlug] = useState("")
  const [slugEdited, setSlugEdited] = useState(false)
  const [editingSlug, setEditingSlug] = useState(false)
  const [description, setDescription] = useState("")
  const [marginPct, setMarginPct] = useState(20)

  const [pStore, setPStore] = useState("")
  const [pDesign, setPDesign] = useState("")
  const [pBase, setPBase] = useState(89000)
  const [pPrice, setPPrice] = useState(119000)
  const [pStock, setPStock] = useState(0)
  const [pPreorder, setPPreorder] = useState(true)

  const effectiveSlug = slugEdited ? customSlug : slugify(name)
  const exampleBase = 89000
  const exampleSell = priceWithMargin(exampleBase, marginPct, 1000)

  const load = useCallback(async () => {
    const r = await api("/api/merch/store")
    if (r.ok) setData(r.data)
    else setError(r.data?.error || "Gagal memuat daftar toko")
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load, meLoading])

  const mine = useMemo(
    () => data.mine || { stores: [], products: [], designs: [] },
    [data.mine],
  )
  const designById = useMemo(
    () => new Map<string, DesignItem>((mine.designs || []).map(d => [d.id, d])),
    [mine.designs],
  )

  async function act(body: Record<string, unknown>, okText: string, key = String(body.action || "act")) {
    setBusy(key); setError("")
    try {
      const r = await postJson("/api/merch/store", body)
      if (!r.ok) { setError(r.data?.error || "Perubahan toko belum berhasil"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function createStore(e: React.FormEvent) {
    e.preventDefault()
    if (effectiveSlug.length < 3) {
      setError("Alamat toko minimal 3 karakter. Lengkapi nama toko atau ubah alamat.")
      return
    }
    const r = await act({
      action: "store_create",
      slug: effectiveSlug,
      name: name.trim(),
      description: description.trim(),
      margin_pct: marginPct,
    }, "Toko berhasil dibuat! Tambahkan produk lalu ajukan tinjauan agar bisa tayang.", "create")
    if (r) {
      setName("")
      setCustomSlug("")
      setSlugEdited(false)
      setEditingSlug(false)
      setDescription("")
      if (r.store?.id) setPStore(r.store.id)
    }
  }

  function onBaseChange(next: number) {
    setPBase(next)
    if (pPrice < next) setPPrice(next)
  }

  function onDesignSelect(nextId: string) {
    setPDesign(nextId)
    const designsList = (mine.designs || []) as Array<{ id: string; product?: string }>
    const storesList = (mine.stores || []) as Array<{ id: string; margin_pct?: number }>
    const found = designsList.find(d => d.id === nextId)
    if (found?.product) {
      const suggestedBase = roundToStep(basePriceOf(found.product), 1000, 1000, 100_000_000)
      const selectedStore = storesList.find(s => s.id === pStore)
      const pct = Number(selectedStore?.margin_pct ?? marginPct) || 20
      setPBase(suggestedBase)
      setPPrice(priceWithMargin(suggestedBase, pct, 1000))
    }
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault()
    const r = await act({
      action: "product_create",
      storeId: pStore,
      designId: pDesign,
      base_cost_idr: pBase,
      price_idr: pPrice,
      stock: pStock,
      preorder: pPreorder,
    }, "Produk ditambahkan dan siap ditinjau tim Stadione.", "addprod")
    if (r) { setPDesign(""); setPBase(89000); setPPrice(119000); setPStock(0) }
  }

  async function copyStoreLink(store: StoreItem, msg = "Tautan toko berhasil disalin.") {
    const url = storePublicUrl(store.slug, typeof window !== "undefined" ? window.location.origin : "")
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(store.id)
      show("ok", msg)
      window.setTimeout(() => setCopiedId(curr => (curr === store.id ? "" : curr)), 2500)
    } catch {
      show("info", `Salin tautan toko ini: ${url}`)
    }
  }

  async function shareStore(store: StoreItem) {
    const url = storePublicUrl(store.slug, typeof window !== "undefined" ? window.location.origin : "")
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
    await copyStoreLink(store, "Tautan toko disalin — siap ditempel dan dibagikan.")
  }

  function jumpToCreateStore() {
    const target = document.getElementById("buat-toko") || document.getElementById("kelola-toko")
    target?.scrollIntoView({ behavior: "smooth", block: "start" })
    const input = document.getElementById("store-name") as HTMLInputElement | null
    if (input) window.setTimeout(() => input.focus(), 350)
  }

  if (loading || meLoading) return <div className="m-wrap"><div className="m-empty">Memuat toko…</div></div>

  const publicStores = data.stores || []
  const storeProducts = (storeId: string) => (mine.products || []).filter(p => p.store_id === storeId)

  return (
    <div className="m-wrap">
      <div className="m-kicker">Toko resmi</div>
      <h1 className="m-h2" style={{ margin: "6px 0 8px" }}>Toko resmi komunitas &amp; kreator</h1>
      <p className="m-lead" style={{ fontSize: 14 }}>
        Jual koleksi jersey dan merchandise komunitasmu tanpa ribet urus produksi. Atur keuntungan sendiri; tokomu langsung tampil setelah lolos tinjauan tim Stadione.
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
        <SectionHead
          kicker="Etalase publik"
          title="Toko yang sedang tayang"
          desc={publicStores.length > 0 ? `${publicStores.length} toko resmi siap dikunjungi` : "Jadilah komunitas pertama yang buka toko resmi"}
          action={
            <button type="button" className="m-btn m-btn-primary" onClick={jumpToCreateStore}>
              Buka toko sendiri
            </button>
          }
        />
        {publicStores.length === 0 ? (
          <div className="m-empty m-stack" style={{ alignItems: "center", padding: "28px 18px" }}>
            <div className="m-h3" style={{ margin: 0 }}>Belum ada toko tayang. Buka tokomu sendiri</div>
            <p className="m-small m-muted" style={{ margin: 0, maxWidth: "48ch" }}>
              Pasang desain komunitas atau karyamu, tentukan harga jual, dan bagikan tautan toko ke anggota maupun pendukungmu.
            </p>
            <div className="m-btn-row">
              <button type="button" className="m-btn m-btn-primary" onClick={jumpToCreateStore}>
                Buka toko sekarang
              </button>
              <Link href="/merch/studio/new" className="m-btn">
                Buat desain dulu
              </Link>
            </div>
          </div>
        ) : (
          <div className="m-grid m-grid-3">
            {publicStores.map(s => {
              const products = (data.products || []).filter(p => p.store_id === s.id)
              const prices = products.map(p => Number(p.price_idr)).filter((n: number) => Number.isFinite(n) && n > 0)
              const minPrice = prices.length > 0 ? Math.min(...prices) : null
              const seed = storePreviewSeed(s.slug || s.id)
              const firstProd = products[0]
              const spec = {
                product: firstProd?.product || seed.product,
                template: Number.isFinite(Number(firstProd?.template)) ? Number(firstProd.template) : seed.template,
                colors: Array.isArray(firstProd?.colors) && firstProd.colors.length === 3
                  ? firstProd.colors
                  : paletteOf(seed.paletteIndex),
                font: 0,
                collar: "Bulat",
                sleeve: "Pendek",
                name: "",
                number: "",
                position: 0,
              }
              return (
                <Link key={s.id} href={`/merch/store/${s.slug}`} className="m-store-card">
                  <div className="m-store-art">
                    <KitPreview spec={spec} />
                  </div>
                  <div className="m-store-body">
                    <div className="m-row-between">
                      <strong style={{ fontSize: 16 }}>{s.name}</strong>
                      <span className="m-pill m-pill-lime">{products.length} produk</span>
                    </div>
                    <span className="m-small m-muted">{s.description || "Koleksi resmi komunitas di Stadione Merch."}</span>
                    <div className="m-row-between" style={{ marginTop: "auto", paddingTop: 6 }}>
                      <span className="m-small m-muted">
                        {minPrice ? <>Mulai <strong style={{ color: "var(--ink)" }}>{fmtIdr(minPrice)}</strong></> : "Koleksi resmi"}
                      </span>
                      <span className="m-link">Kunjungi toko →</span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      <section className="m-section" id="kelola-toko">
        <SectionHead
          kicker="Kelola toko"
          title="Toko saya"
          desc="Buat toko, tambahkan produk dari desain tersimpan, ajukan tinjauan, lalu bagikan tautannya."
        />
        {!me ? (
          <NeedLogin title="Masuk untuk membuka dan mengelola toko resmi" />
        ) : (
          <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
            <div className="m-stack">
              <form id="buat-toko" className="m-card m-stack" onSubmit={createStore}>
                <h2 className="m-h3" style={{ margin: 0 }}>Buat toko baru</h2>
                <div className="m-field">
                  <label htmlFor="store-name">Nama toko</label>
                  <input id="store-name" className="m-input" required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Contoh: Jersey Komunitas Garuda" />
                </div>
                <div className="m-field">
                  <div className="m-label">Alamat toko</div>
                  <div className="m-slug-preview">
                    <span className="m-slug-url m-mono">
                      /merch/store/<strong>{effectiveSlug || "nama-toko"}</strong>
                    </span>
                    <div className="m-row" style={{ gap: 6 }}>
                      {slugEdited && (
                        <button type="button" className="m-btn m-btn-sm" onClick={() => { setSlugEdited(false); setCustomSlug("") }}>
                          Pakai otomatis
                        </button>
                      )}
                      <button type="button" className="m-btn m-btn-sm" onClick={() => setEditingSlug(v => !v)}>
                        {editingSlug ? "Selesai" : "Ubah alamat"}
                      </button>
                    </div>
                  </div>
                  {editingSlug && (
                    <input
                      id="store-slug"
                      className="m-input"
                      minLength={3}
                      maxLength={48}
                      pattern="[a-z0-9-]{3,48}"
                      value={effectiveSlug}
                      onChange={e => { setSlugEdited(true); setCustomSlug(sanitizeSlug(e.target.value)) }}
                      placeholder="jersey-komunitas"
                    />
                  )}
                  <span className="m-small m-muted">
                    {effectiveSlug.length > 0 && effectiveSlug.length < 3
                      ? "Minimal 3 karakter (huruf kecil, angka, atau tanda hubung)."
                      : "Dibuat otomatis dari nama toko. Bisa diubah kapan saja."}
                  </span>
                </div>
                <div className="m-field">
                  <label htmlFor="store-desc">Deskripsi toko</label>
                  <textarea id="store-desc" className="m-textarea" maxLength={400} value={description} onChange={e => setDescription(e.target.value)} placeholder="Ceritakan singkat tentang komunitas atau koleksi tokomu" />
                </div>
                <div className="m-field">
                  <div className="m-row-between">
                    <label htmlFor="store-margin">Keuntungan yang diinginkan</label>
                    <span className="m-pill m-pill-lime">{marginPct}%</span>
                  </div>
                  <input id="store-margin" type="range" min={0} max={100} value={marginPct} onChange={e => setMarginPct(Number(e.target.value))} />
                  <div className="m-card m-card-soft m-small" style={{ padding: "10px 12px" }}>
                    <strong>Contoh harga:</strong> biaya dasar {fmtIdr(exampleBase)} → harga jual <strong>{fmtIdr(exampleSell)}</strong>{" "}
                    <span className="m-muted">(keuntungan {fmtIdr(exampleSell - exampleBase)}/pcs)</span>
                  </div>
                </div>
                <div>
                  <button type="submit" className="m-btn m-btn-primary" disabled={busy === "create" || effectiveSlug.length < 3}>
                    {busy === "create" ? "Membuat toko…" : "Buat toko"}
                  </button>
                </div>
              </form>

              {(mine.stores || []).length > 0 && (
                <form id="tambah-produk" className="m-card m-stack" onSubmit={addProduct}>
                  <h2 className="m-h3" style={{ margin: 0 }}>Tambah produk ke toko</h2>
                  <div className="m-field">
                    <label htmlFor="p-store">Pilih toko</label>
                    <select id="p-store" className="m-select" required value={pStore} onChange={e => setPStore(e.target.value)}>
                      <option value="">— Pilih toko —</option>
                      {(mine.stores || []).map(s => (
                        <option key={s.id} value={s.id}>{s.name} ({stateLabel(s.moderation)})</option>
                      ))}
                    </select>
                  </div>
                  <div className="m-field">
                    <label htmlFor="p-design">Pilih desain milikmu</label>
                    <select id="p-design" className="m-select" required value={pDesign} onChange={e => onDesignSelect(e.target.value)}>
                      <option value="">— Pilih desain —</option>
                      {(mine.designs || []).map(d => (
                        <option key={d.id} value={d.id}>{d.name} · {d.product} · versi {d.revision}</option>
                      ))}
                    </select>
                    {(mine.designs || []).length === 0 && (
                      <span className="m-small m-muted">Belum ada desain tersimpan. <Link href="/merch/studio/new" className="m-link">Buat desain di Studio</Link>.</span>
                    )}
                  </div>
                  <div className="m-field">
                    <div className="m-label">Biaya dasar (kelipatan Rp 1.000)</div>
                    <Stepper
                      id="p-base"
                      value={pBase}
                      onChange={onBaseChange}
                      min={1000}
                      max={100_000_000}
                      step={1000}
                      format={fmtIdr}
                      ariaLabel="Biaya dasar produk"
                      chips={[49000, 65000, 89000, 119000, 159000].map(v => ({ value: v, label: fmtIdr(v) }))}
                    />
                  </div>
                  <div className="m-field">
                    <div className="m-label">Harga jual (kelipatan Rp 1.000, minimal sama dengan biaya dasar)</div>
                    <Stepper
                      id="p-price"
                      value={pPrice}
                      onChange={setPPrice}
                      min={pBase}
                      max={200_000_000}
                      step={1000}
                      format={fmtIdr}
                      ariaLabel="Harga jual produk"
                      chips={[15, 25, 35, 50].map(pct => {
                        const val = priceWithMargin(pBase, pct, 1000)
                        return { value: val, label: fmtIdr(val), hint: `+${pct}%` }
                      })}
                    />
                    <span className="m-small m-muted">
                      Keuntungan per potong: {fmtIdr(Math.max(0, pPrice - pBase))} ({pBase > 0 ? Math.round(((pPrice - pBase) / pBase) * 100) : 0}%).
                    </span>
                  </div>
                  <div className="m-field">
                    <div className="m-label">Stok awal</div>
                    <Stepper
                      id="p-stock"
                      value={pStock}
                      onChange={setPStock}
                      min={0}
                      max={1000000}
                      step={1}
                      format={n => `${n.toLocaleString("id-ID")} pcs`}
                      ariaLabel="Stok produk"
                      chips={[0, 10, 25, 50, 100].map(v => ({ value: v, label: `${v}` }))}
                    />
                    <label className="m-check" style={{ display: "flex", marginTop: 4 }}>
                      <input type="checkbox" checked={pPreorder} onChange={e => setPPreorder(e.target.checked)} /> Buka sebagai preorder (diproduksi saat ada pesanan)
                    </label>
                  </div>
                  <div>
                    <button type="submit" className="m-btn m-btn-primary" disabled={busy === "addprod"}>
                      {busy === "addprod" ? "Menambahkan…" : "Tambah produk"}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="m-stack">
              {(mine.stores || []).length === 0 && (
                <StateMessage
                  title="Belum punya toko resmi"
                  message="Isi formulir di samping untuk membuat tokomu. Setelah itu tambahkan produk dan ajukan tinjauan."
                  actionHref="/merch/studio/new"
                  actionLabel="Buat desain dulu"
                />
              )}
              {(mine.stores || []).map(s => {
                const prods = storeProducts(s.id)
                const mod = storeModerationSummary({
                  moderation: s.moderation,
                  published: s.published,
                  hasProducts: prods.length > 0,
                  rejectionReason: s.rejection_reason || s.moderation_note || s.note || null,
                })
                return (
                  <div key={s.id} className="m-card m-stack">
                    <div className="m-panel-title" style={{ marginBottom: 0 }}>
                      <div>
                        <h2 className="m-h3" style={{ margin: 0 }}>{s.name}</h2>
                        <span className="m-small m-muted m-mono">/merch/store/{s.slug}</span>
                      </div>
                      <Pill tone={mod.tone}>{mod.headline}</Pill>
                    </div>

                    <StatusSteps steps={mod.steps} />

                    <div className="m-next-banner" data-tone={mod.tone}>
                      <span className="m-small">{mod.description}</span>
                    </div>

                    <div className="m-btn-row">
                      {s.moderation !== "approved" ? (
                        <button
                          type="button"
                          className="m-btn m-btn-primary m-btn-sm"
                          disabled={busy === "submit:" + s.id || prods.length === 0}
                          onClick={() => act({ action: "store_submit", storeId: s.id }, "Toko diajukan untuk ditinjau tim Stadione.", "submit:" + s.id)}
                        >
                          {busy === "submit:" + s.id
                            ? "Mengajukan…"
                            : s.moderation === "rejected"
                              ? "Ajukan tinjauan ulang"
                              : "Ajukan tinjauan"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={s.published ? "m-btn m-btn-sm" : "m-btn m-btn-primary m-btn-sm"}
                          disabled={busy === "pub:" + s.id}
                          onClick={() => act(
                            { action: "store_publish", storeId: s.id, published: !s.published },
                            s.published ? "Toko disembunyikan sementara dari daftar publik." : "Toko kini tayang di daftar publik!",
                            "pub:" + s.id,
                          )}
                        >
                          {s.published ? "Sembunyikan sementara" : "Tayangkan toko"}
                        </button>
                      )}
                      {s.moderation === "approved" && s.published && (
                        <Link href={`/merch/store/${s.slug}`} className="m-btn m-btn-sm">Lihat toko</Link>
                      )}
                      <button
                        type="button"
                        className="m-btn m-btn-sm"
                        onClick={() => copyStoreLink(s)}
                      >
                        {copiedId === s.id ? "Tautan tersalin" : "Salin tautan toko"}
                      </button>
                      <button
                        type="button"
                        className="m-btn m-btn-sm"
                        onClick={() => shareStore(s)}
                      >
                        Bagikan
                      </button>
                    </div>

                    {prods.length === 0 ? (
                      <div className="m-empty m-stack" style={{ alignItems: "center" }}>
                        <p className="m-small m-muted" style={{ margin: 0 }}>
                          Belum ada produk di toko ini. Tambahkan produk dulu supaya toko bisa diajukan.
                        </p>
                        <div className="m-btn-row">
                          <button
                            type="button"
                            className="m-btn m-btn-primary m-btn-sm"
                            onClick={() => {
                              setPStore(s.id)
                              document.getElementById("tambah-produk")?.scrollIntoView({ behavior: "smooth", block: "start" })
                            }}
                          >
                            Tambah produk ke toko ini
                          </button>
                          <Link href="/merch/studio/new" className="m-btn m-btn-sm">Buat desain baru</Link>
                        </div>
                      </div>
                    ) : (
                      <div className="m-table-wrap">
                        <table className="m-table">
                          <thead>
                            <tr><th>Produk</th><th>Harga</th><th>Ketersediaan</th><th>Tinjauan</th><th>Aksi</th></tr>
                          </thead>
                          <tbody>
                            {prods.map(p => {
                              const des = designById.get(p.design_id)
                              const avail = storeProductBuyState({ stock: p.stock, preorder: p.preorder, qty: 1 })
                              return (
                                <tr key={p.id}>
                                  <td>
                                    <strong>{des?.name || "Produk toko"}</strong>
                                    {des?.product && <div className="m-small m-muted">{des.product}</div>}
                                  </td>
                                  <td>
                                    {fmtIdr(p.price_idr)}
                                    <div className="m-small m-muted">dasar {fmtIdr(p.base_cost_idr)}</div>
                                  </td>
                                  <td><Pill tone={avail.badgeTone}>{avail.badgeLabel}</Pill></td>
                                  <td><StatePill state={p.moderation} /></td>
                                  <td>
                                    <button
                                      type="button"
                                      className="m-btn m-btn-sm"
                                      disabled={busy === "toggle:" + p.id}
                                      onClick={() => act(
                                        { action: "product_update", storeId: s.id, storeProductId: p.id, active: !p.active },
                                        p.active ? "Produk dinonaktifkan sementara." : "Produk diaktifkan kembali.",
                                        "toggle:" + p.id,
                                      )}
                                    >
                                      {p.active ? "Nonaktifkan" : "Aktifkan"}
                                    </button>
                                  </td>
                                </tr>
                              )
                            })}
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
