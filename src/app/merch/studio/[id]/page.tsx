"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  PRODUCTS, FONTS, SIZES, ZONES, POSITIONS, PALETTES,
  sleeveOptions, collarVisible, supportsNameNumber, estimateUnitIdr,
} from "@/lib/merch/catalog"
import {
  api, postJson, fmtIdr, paletteOf, paletteIndex, KitPreview, Alert, NoticeView, useNotice, useMe, LoginPrompt, fmtDate,
} from "../../_ui"

export default function StudioPage() {
  const params = useParams<{ id: string }>()
  const rawId = params?.id
  const routeId = Array.isArray(rawId) ? rawId[0] : String(rawId || "new")
  const isNew = routeId === "new"

  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()

  const [designId, setDesignId] = useState<string | null>(isNew ? null : routeId)
  const [revision, setRevision] = useState<number | null>(null)
  const [loading, setLoading] = useState(!isNew)
  const [loadError, setLoadError] = useState("")

  const [designName, setDesignName] = useState("Desain baru")
  const [product, setProduct] = useState("Bola")
  const [template, setTemplate] = useState(0)
  const [palette, setPalette] = useState(0)
  const [font, setFont] = useState(0)
  const [collar, setCollar] = useState("Bulat")
  const [sleeve, setSleeve] = useState("Pendek")
  const [nameText, setNameText] = useState("")
  const [numberText, setNumberText] = useState("")
  const [position, setPosition] = useState(0)
  const [qty, setQty] = useState(1)
  const [size, setSize] = useState("L")
  const [zone, setZone] = useState("DIY")

  const [logo, setLogo] = useState<any>(null)
  const [logoErr, setLogoErr] = useState("")
  const [uploading, setUploading] = useState(false)
  const [rightsOk, setRightsOk] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [view, setView] = useState<"front" | "back" | "spin">("front")
  const [meshState, setMeshState] = useState<"idle" | "none" | "found">("idle")

  const [opts, setOpts] = useState<any>({ options: [], shipping: null, rfq: false })
  const [slotId, setSlotId] = useState("")
  const [optsLoading, setOptsLoading] = useState(false)

  const [saving, setSaving] = useState(false)
  const [quoting, setQuoting] = useState(false)
  const [quote, setQuote] = useState<any>(null)
  const [quoteError, setQuoteError] = useState("")
  const [lastSaved, setLastSaved] = useState<{ designId: string; revision: number; checksum: string } | null>(null)

  const colors = paletteOf(palette)
  const nameAllowed = supportsNameNumber(product)
  const sleeveChoices = sleeveOptions(product)
  const showCollar = collarVisible(product)

  // Initial query params (guest quick start)
  useEffect(() => {
    if (!isNew) return
    const sp = new URLSearchParams(window.location.search)
    const p = sp.get("product")
    if (p && (PRODUCTS as readonly string[]).includes(p)) setProduct(p)
    const t = Number(sp.get("template"))
    if (Number.isInteger(t) && t >= 0 && t < 30) setTemplate(t)
    const pal = Number(sp.get("palette"))
    if (Number.isInteger(pal) && pal >= 0 && pal < PALETTES.length) setPalette(pal)
  }, [isNew])

  // Load saved design when editing
  useEffect(() => {
    if (isNew) return
    let cancelled = false
    ;(async () => {
      setLoading(true); setLoadError("")
      const r = await api(`/api/merch/designs/${routeId}`)
      if (cancelled) return
      if (!r.ok) {
        setLoadError(r.status === 401 ? "Masuk untuk membuka desain tersimpan." : (r.data?.error || "Desain tidak ditemukan"))
        setLoading(false)
        return
      }
      const d = r.data.design
      setDesignId(d.id)
      setRevision(d.revision)
      setDesignName(d.name || "Desain")
      setProduct(d.product)
      setTemplate(Number(d.template) || 0)
      setPalette(paletteIndex(d.colors))
      setFont(Number(d.font) || 0)
      setCollar(d.collar || "Bulat")
      setSleeve(d.sleeve || "Pendek")
      setNameText(d.name_text || "")
      setNumberText(d.number_text || "")
      setPosition(Number(d.position) || 0)
      if (d.logo_asset_id) {
        setLogo({ id: d.logo_asset_id, ...(r.data.logo || {}), asset_id: d.logo_asset_id })
      }
      setLoading(false)
    })()
    return () => { cancelled = true }
  }, [isNew, routeId])

  // Keep sleeve/collar valid when product changes
  useEffect(() => {
    if (!sleeveChoices.includes(sleeve)) setSleeve(sleeveChoices[0])
    if (!showCollar) setCollar("Bulat")
    if (!nameAllowed) { setNameText(""); setNumberText("") }
  }, [product]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load live vendor availability (options) when inputs change
  useEffect(() => {
    const handle = window.setTimeout(async () => {
      setOptsLoading(true)
      const r = await api(`/api/merch/options?product=${encodeURIComponent(product)}&qty=${qty}&zone=${encodeURIComponent(zone)}`)
      if (r.ok) {
        const options = r.data.options || []
        setOpts({ options, shipping: r.data.shipping, rfq: r.data.rfq })
        const cur = options.find((o: any) => o.slot_id === slotId && !o.unavailable_reason)
        if (!cur) {
          const first = options.find((o: any) => !o.unavailable_reason)
          setSlotId(first?.slot_id || "")
        }
      } else {
        setOpts({ options: [], shipping: null, rfq: false })
        setSlotId("")
      }
      setOptsLoading(false)
    }, 250)
    return () => window.clearTimeout(handle)
  }, [product, qty, zone]) // eslint-disable-line react-hooks/exhaustive-deps

  // Invalidate quote when spec changes
  useEffect(() => { setQuote(null); setQuoteError("") }, [product, template, palette, font, collar, sleeve, nameText, numberText, position, qty, size, zone, slotId, logo?.id])

  // Check approved vendor mesh availability for spin view
  useEffect(() => {
    if (view !== "spin") { setMeshState("idle"); return }
    const opt = (opts.options || []).find((o: any) => o.slot_id === slotId)
    if (!opt?.vendor_id) { setMeshState("none"); return }
    let cancelled = false
    ;(async () => {
      const r = await api(`/api/merch/mesh?vendorId=${encodeURIComponent(opt.vendor_id)}&product=${encodeURIComponent(product)}&template=${template}`)
      if (cancelled) return
      setMeshState(r.ok ? "found" : "none")
    })()
    return () => { cancelled = true }
  }, [view, slotId, product, template, opts.options])

  const kitSpec = useMemo(() => ({
    product, template, colors, font, collar, sleeve,
    name: nameAllowed ? nameText : "", number: nameAllowed ? numberText : "",
    position, logo: logo?.asset_id ? `/api/merch/assets/${logo.asset_id}` : undefined,
  }), [product, template, colors, font, collar, sleeve, nameAllowed, nameText, numberText, position, logo])

  const selectedOption = useMemo(() => (opts.options || []).find((o: any) => o.slot_id === slotId && !o.unavailable_reason) || null, [opts.options, slotId])
  const estimateUnit = selectedOption ? Number(selectedOption.unit_idr) : estimateUnitIdr({ product, tier: 0, sleeve, qty })
  const estimateShipping = selectedOption ? Number(selectedOption.shipping_idr) : Number(opts.shipping ? Number(opts.shipping.base_idr) + Number(opts.shipping.per_unit_idr) * qty : 0)
  const estimateTotal = estimateUnit * qty + estimateShipping

  async function uploadLogo(file: File) {
    setLogoErr("")
    if (!rightsOk) { setLogoErr("Centang konfirmasi hak penggunaan logo terlebih dahulu."); return }
    if (!file) return
    if (file.size > 5 * 1024 * 1024) { setLogoErr("Ukuran logo maksimal 5 MB."); return }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setLogoErr("Format logo harus PNG, JPEG, atau WebP (SVG tidak diterima).")
      return
    }
    setUploading(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const rd = new FileReader()
        rd.onload = () => resolve(String(rd.result || ""))
        rd.onerror = () => reject(new Error("read"))
        rd.readAsDataURL(file)
      })
      const r = await postJson("/api/merch/assets", {
        data: dataUrl, filename: file.name || "logo", kind: "logo_original", licenseAttested: true,
      })
      if (!r.ok) {
        onApiError(r)
        return
      }
      const a = r.data.asset
      setLogo({ ...a, asset_id: a.id })
      show("ok", r.data.duplicate ? "Logo identik sudah pernah diunggah — memakai aset yang sama." : "Logo berhasil diunggah dan tersimpan privat.")
    } catch {
      setLogoErr("Gagal membaca berkas logo.")
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  function onApiError(r: { status: number; data: any }) {
    if (r.status === 401) { show("error", "Masuk terlebih dahulu untuk menyimpan desain dan meminta harga."); return }
    const msg = r.data?.error || "Permintaan gagal diproses"
    show("error", msg)
  }

  async function saveDesign(): Promise<{ designId: string; revision: number; checksum: string } | null> {
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        id: designId || undefined,
        name: designName,
        logoAssetId: logo?.asset_id || logo?.id || null,
        input: {
          product, template, colors, font, collar, sleeve,
          name: nameAllowed ? nameText : "", number: nameAllowed ? numberText : "", position,
        },
      }
      const r = await postJson("/api/merch/designs", payload)
      if (!r.ok) { onApiError(r); return null }
      const saved = { designId: r.data.designId, revision: r.data.revision, checksum: r.data.checksum }
      setDesignId(saved.designId)
      setRevision(saved.revision)
      setLastSaved(saved)
      show("ok", r.data.unchanged ? "Desain tidak berubah — revisi tetap." : `Desain tersimpan (revisi ${saved.revision}).`)
      return saved
    } finally {
      setSaving(false)
    }
  }

  async function handleQuote() {
    setQuoteError(""); setQuoting(true)
    try {
      const saved = await saveDesign()
      if (!saved) return
      if (!slotId) {
        setQuoteError("Belum ada slot vendor tersedia untuk kombinasi kategori, jumlah, dan zona ini. Ubah jumlah/zona atau coba kategori lain.")
        return
      }
      const body = {
        kind: "single", designId: saved.designId, designRevision: saved.revision,
        qty, size, zone, slotId,
      }
      const r = await postJson("/api/merch/quote", body)
      if (!r.ok) {
        if (r.status === 401) onApiError(r)
        else setQuoteError(r.data?.error || "Harga belum dapat dihitung")
        return
      }
      setQuote(r.data.quote)
      show("ok", "Penawaran server dibuat. Harga berlaku 15 menit.")
    } finally {
      setQuoting(false)
    }
  }

  const previewSpec = view === "back" ? { ...kitSpec } : kitSpec

  if (loading || meLoading) {
    return <div className="m-wrap"><div className="m-empty">Memuat studio…</div></div>
  }
  if (loadError) {
    return (
      <div className="m-wrap m-wrap-narrow">
        {loadError.includes("Masuk") ? <LoginPrompt text="Masuk untuk membuka desain" /> : <Alert kind="error">{loadError}</Alert>}
      </div>
    )
  }

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 18 }}>
        <div>
          <div className="m-kicker">Studio Desain</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>{designId ? "Ubah desain" : "Desain baru"}</h1>
          <p className="m-small m-muted" style={{ margin: 0 }}>
            {designId ? <span className="m-mono">ID {designId.slice(0, 8)}… · revisi {revision ?? 1}</span> : "Pilih opsi visual di bawah — tanpa mengetik kecuali nama cetak dan nama desain."}
          </p>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/my" className="m-btn">Desain saya</Link>
          <Link href="/merch/templates" className="m-btn">Galeri motif</Link>
        </div>
      </div>

      <NoticeView notice={notice} />

      {!me && (
        <div style={{ marginBottom: 16 }}>
          <div className="m-card m-card-lime m-row-between">
            <div>
              <strong>Tamu bebas mencoba Studio.</strong>{" "}
              <span className="m-small m-muted">Masuk hanya diperlukan untuk menyimpan desain, mengunggah logo, dan memesan.</span>
            </div>
            <Link href="/login?redirect=/merch" className="m-btn m-btn-primary">Masuk untuk menyimpan &amp; memesan</Link>
          </div>
        </div>
      )}

      {(
        <div className="m-card m-studio-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 0.95fr) minmax(0, 1.05fr)", gap: 18, padding: 0, background: "transparent", border: "none" }}>
          {/* LEFT: Preview + price */}
          <div className="m-stack" style={{ position: "sticky", top: 70, alignSelf: "start" }}>
            <div className="m-kit-stage">
              <div className="m-kit-tabs">
                <button type="button" className="m-choice" style={{ flexDirection: "row", width: "auto", padding: "7px 12px" }} data-active={view === "front"} onClick={() => setView("front")}>Depan</button>
                <button type="button" className="m-choice" style={{ flexDirection: "row", width: "auto", padding: "7px 12px" }} data-active={view === "back"} onClick={() => setView("back")}>Belakang</button>
                <button type="button" className="m-choice" style={{ flexDirection: "row", width: "auto", padding: "7px 12px" }} data-active={view === "spin"} onClick={() => setView("spin")}>Putar 360°</button>
              </div>
              <KitPreview spec={previewSpec} back={view === "back"} spin={view === "spin"} />
              {view === "back" && !nameAllowed && (
                <p className="m-small m-muted" style={{ margin: 0 }}>Kategori {product} tidak memiliki panel nama/nomor punggung.</p>
              )}
              {view === "spin" && (
                <p className="m-small" style={{ margin: 0, color: "var(--m-ink-2)" }}>
                  {meshState === "found"
                    ? "Mesh UV vendor yang disetujui tersedia untuk kategori ini."
                    : meshState === "none"
                      ? "Mesh UV / pola panel vendor yang disetujui belum tersedia untuk kategori ini — pratinjau 360° memakai rotasi SVG 2D (fallback)."
                      : "Memeriksa ketersediaan mesh UV vendor…"}
                </p>
              )}
              <div className="m-row-between">
                <span className="m-small m-muted">Pratinjau ilustratif 2D — bukan pola potong atau acuan warna final.</span>
                <span className="m-pill">Motif {template + 1}/30 · {palette + 1}/10</span>
              </div>
            </div>

            <div className="m-card">
              <div className="m-panel-title"><h3 className="m-h3">Ringkasan harga</h3><span className="m-pill m-pill-lime">Estimasi</span></div>
              <div className="m-summary">
                <div className="m-summary-row"><span>{product} × {qty} pcs</span><span>{fmtIdr(estimateUnit)}/pcs</span></div>
                <div className="m-summary-row"><span>Ongkir zona {zone}</span><span>{fmtIdr(estimateShipping)}</span></div>
                {selectedOption ? (
                  <div className="m-summary-row"><span className="m-muted">Vendor terpilih</span><span>{selectedOption.vendor_name} {selectedOption.carrier ? `· ${selectedOption.carrier}` : ""}</span></div>
                ) : (
                  <div className="m-summary-row"><span className="m-muted">Vendor</span><span className="m-muted">{optsLoading ? "memeriksa…" : "belum tersedia"}</span></div>
                )}
                <div className="m-summary-row m-total"><span>Estimasi total</span><span>{fmtIdr(estimateTotal)}</span></div>
              </div>
              <p className="m-small m-muted" style={{ margin: "10px 0 0" }}>
                Angka di atas estimasi langsung. Harga resmi dan ketersediaan slot dikunci server melalui tombol Harga &amp; Pesan.
              </p>
              {quote && (
                <div className="m-stack" style={{ marginTop: 12 }}>
                  <hr className="m-divider" style={{ margin: 0 }} />
                  <div className="m-row-between">
                    <strong>Penawaran resmi</strong>
                    <span className="m-pill m-pill-ok">Berlaku s/d {fmtDate(quote.expires_at)}</span>
                  </div>
                  <div className="m-summary">
                    <div className="m-summary-row"><span>Subtotal</span><span>{fmtIdr(quote.subtotal_idr)}</span></div>
                    <div className="m-summary-row"><span>Ongkir {quote.shipping_label || ""}</span><span>{fmtIdr(quote.shipping_idr)}</span></div>
                    <div className="m-summary-row"><span>Estimasi tiba</span><span>{quote.etc_min_days}–{quote.etc_max_days} hari</span></div>
                    <div className="m-summary-row m-total"><span>Total</span><span>{fmtIdr(quote.total_idr)}</span></div>
                  </div>
                  <Link href={`/merch/checkout?quoteId=${quote.id}`} className="m-btn m-btn-primary m-btn-block m-btn-lg">Lanjut ke checkout →</Link>
                </div>
              )}
              {quoteError && <Alert kind="error">{quoteError}</Alert>}
            </div>
          </div>

          {/* RIGHT: Editor */}
          <div className="m-stack">
            <div className="m-card m-stack">
              <div className="m-field">
                <label htmlFor="design-name">Nama desain (untuk arsip &amp; tim)</label>
                <input id="design-name" className="m-input" maxLength={80} value={designName} onChange={e => setDesignName(e.target.value)} placeholder="Contoh: Jersey Futsal Garuda" />
              </div>
              <div className="m-panel-title" style={{ marginBottom: 0 }}>
                <h2 className="m-h3">1. Kategori</h2>
                <span className="m-small m-muted">12 kategori</span>
              </div>
              <div className="m-choice-grid-wide">
                {PRODUCTS.map(p => (
                  <button key={p} type="button" className="m-choice" data-active={product === p} onClick={() => setProduct(p)} aria-pressed={product === p}>
                    {p}
                    <small>Mulai {fmtIdr(estimateUnitIdr({ product: p, qty }))}/pcs</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="m-card m-stack">
              <div className="m-panel-title" style={{ marginBottom: 0 }}>
                <h2 className="m-h3">2. Motif</h2>
                <span className="m-small m-muted">Motif aktif: <strong>{template + 1}</strong></span>
              </div>
              <div className="m-choice-grid m-motif-pick">
                {Array.from({ length: 30 }, (_, i) => (
                  <button key={i} type="button" className="m-choice" data-active={template === i} onClick={() => setTemplate(i)} aria-label={`Motif ${i + 1}`} aria-pressed={template === i}>
                    <div className="m-choice-art" style={{ width: "100%" }}>
                      <KitPreview spec={{ product, template: i, colors, font: 0 }} />
                    </div>
                    <span className="m-small">Motif {String(i + 1).padStart(2, "0")}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="m-card m-stack">
              <div className="m-panel-title" style={{ marginBottom: 0 }}>
                <h2 className="m-h3">3. Palet warna</h2>
                <span className="m-small m-muted">{palette + 1}/10</span>
              </div>
              <div className="m-choice-grid">
                {PALETTES.map((p, i) => (
                  <button key={i} type="button" className="m-choice" data-active={palette === i} onClick={() => setPalette(i)} aria-label={`Palet warna ${i + 1}`} aria-pressed={palette === i}>
                    <span className="m-swatch">{(p as readonly string[]).map((c, j) => <span key={j} style={{ background: c }} />)}</span>
                    <span className="m-small">Palet {i + 1}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>4. Gaya &amp; personalisasi</h2>
              <div>
                <div className="m-label" style={{ marginBottom: 8 }}>Font nama &amp; nomor</div>
                <div className="m-choice-grid">
                  {FONTS.map((f, i) => (
                    <button key={f} type="button" className="m-choice" data-active={font === i} onClick={() => setFont(i)} aria-pressed={font === i} style={{ fontFamily: f, fontSize: 17 }}>
                      Aa 10
                      <small style={{ fontFamily: "inherit", fontWeight: 500 }}>{["Arial", "Impact", "Georgia", "Monospace"][i]}</small>
                    </button>
                  ))}
                </div>
              </div>

              {showCollar ? (
                <div>
                  <div className="m-label" style={{ marginBottom: 8 }}>Model kerah</div>
                  <div className="m-btn-row">
                    {["Bulat", "V", "Polo"].map(c => (
                      <button key={c} type="button" className="m-choice" data-active={collar === c} style={{ width: "auto", padding: "8px 14px", flexDirection: "row" }}
                        onClick={() => setCollar(c)} aria-pressed={collar === c}>{c === "Bulat" ? "O-Neck (Bulat)" : c}</button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="m-small m-muted" style={{ margin: 0 }}>Model kerah tidak tersedia untuk kategori {product}.</p>
              )}

              <div>
                <div className="m-label" style={{ marginBottom: 8 }}>Lengan</div>
                <div className="m-btn-row">
                  {sleeveChoices.map(s => (
                    <button key={s} type="button" className="m-choice" data-active={sleeve === s} style={{ width: "auto", padding: "8px 14px", flexDirection: "row" }}
                      onClick={() => setSleeve(s)} aria-pressed={sleeve === s}>{s}</button>
                  ))}
                </div>
              </div>

              {nameAllowed ? (
                <>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <label htmlFor="print-name">Nama cetak (unik)</label>
                      <input id="print-name" className="m-input" maxLength={16} value={nameText} onChange={e => setNameText(e.target.value.toUpperCase())} placeholder="Contoh: RIZKY" />
                      <span className="m-small m-muted">{nameText.length}/16 huruf</span>
                    </div>
                    <div className="m-field">
                      <label htmlFor="print-number">Nomor punggung</label>
                      <input id="print-number" className="m-input" inputMode="numeric" maxLength={3} value={numberText} onChange={e => setNumberText(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} placeholder="1–99" />
                      <span className="m-small m-muted">Hanya angka.</span>
                    </div>
                  </div>
                  <div>
                    <div className="m-label" style={{ marginBottom: 8 }}>Posisi logo dada</div>
                    <div className="m-btn-row">
                      {POSITIONS.map((p, i) => (
                        <button key={p} type="button" className="m-choice" data-active={position === i} style={{ width: "auto", padding: "8px 14px", flexDirection: "row" }}
                          onClick={() => setPosition(i)} aria-pressed={position === i}>{p}</button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <Alert kind="info">Kategori {product} tidak memiliki panel nama/nomor punggung — personalisasi teks dinonaktifkan otomatis.</Alert>
              )}
            </div>

            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>5. Logo (opsional)</h2>
              <label className="m-check">
                <input type="checkbox" checked={rightsOk} onChange={e => setRightsOk(e.target.checked)} />
                <span>Saya memiliki hak atau izin menggunakan logo ini dan bertanggung jawab atas isinya.</span>
              </label>
              <div className="m-row">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }}
                  onChange={e => { const f = e.target.files?.[0]; if (f) uploadLogo(f) }} />
                <button type="button" className="m-btn" disabled={uploading || !rightsOk || !me} onClick={() => fileRef.current?.click()}>
                  {uploading ? "Mengunggah…" : !me ? "Masuk untuk mengunggah logo" : logo ? "Ganti logo" : "Unggah logo (PNG/JPEG/WebP)"}
                </button>
                {logo && (
                  <>
                    <PillLogo logo={logo} />
                    <button type="button" className="m-btn m-btn-sm m-btn-danger" onClick={() => setLogo(null)}>Hapus logo</button>
                  </>
                )}
              </div>
              {!rightsOk && <span className="m-small m-muted">Centang konfirmasi hak cipta untuk mengaktifkan unggahan.</span>}
              {!me && <span className="m-small m-muted">Masuk lewat tombol di atas untuk mengunggah logo dan menyimpan desain.</span>}
              {logo && logo.metrics && (
                <div className="m-row" style={{ gap: 8 }}>
                  <span className="m-pill">{logo.mime || "gambar"} · {logo.width}×{logo.height}</span>
                  {logo.metrics.print_ok_30cm ? <span className="m-pill m-pill-ok">Siap cetak 30 cm</span> : <span className="m-pill m-pill-warn">Resolusi rendah untuk 30 cm</span>}
                  <span className="m-pill">Ketajaman: {logo.metrics.sharpness || "-"}</span>
                </div>
              )}
              {logoErr && <Alert kind="error">{logoErr}</Alert>}
              {me && !logo && <span className="m-small m-muted">Logo disimpan privat di basis data; hanya Anda dan admin yang dapat mengambilnya.</span>}
            </div>

            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>6. Jumlah, ukuran &amp; pengiriman</h2>
              <div className="m-row m-qty-controls" style={{ gap: 8 }}>
                <span className="m-label">Jumlah</span>
                <button type="button" className="m-btn m-btn-sm" aria-label="Kurangi jumlah" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
                <span className="m-pill m-pill-lime" aria-live="polite">{qty} pcs</span>
                <button type="button" className="m-btn m-btn-sm" aria-label="Tambah jumlah" onClick={() => setQty(q => Math.min(10000, q + 1))}>+</button>
                {[1, 12, 24, 50, 100].map(q => (
                  <button key={q} type="button" className="m-choice" data-active={qty === q} style={{ width: "auto", padding: "6px 11px", flexDirection: "row" }}
                    onClick={() => setQty(q)}>{q} pcs</button>
                ))}
              </div>
              <div className="m-form-grid">
                <div className="m-field">
                  <label htmlFor="size">Ukuran default</label>
                  <select id="size" className="m-select" value={size} onChange={e => setSize(e.target.value)}>
                    {SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <span className="m-small m-muted">Untuk tim, setiap anggota memilih ukurannya sendiri.</span>
                </div>
                <div className="m-field">
                  <label htmlFor="zone">Zona pengiriman</label>
                  <select id="zone" className="m-select" value={zone} onChange={e => setZone(e.target.value)}>
                    {ZONES.map(z => <option key={z} value={z}>{z}</option>)}
                  </select>
                  <span className="m-small m-muted">Ongkir dihitung dari tarif aktif zona.</span>
                </div>
              </div>
            </div>

            <div className="m-card m-stack">
              <div className="m-panel-title" style={{ marginBottom: 0 }}>
                <h2 className="m-h3">7. Vendor &amp; kapasitas</h2>
                <span className="m-small m-muted">{optsLoading ? "memeriksa slot…" : `${(opts.options || []).length} layanan`}</span>
              </div>
              {(opts.options || []).length === 0 && !optsLoading && (
                <div className="m-empty">Belum ada layanan vendor untuk kategori ini. Coba kategori lain atau hubungi admin Merch.</div>
              )}
              <div className="m-choice-grid-wide">
                {(opts.options || []).map((o: any) => {
                  const unavailable = !!o.unavailable_reason
                  return (
                    <button key={`${o.vendor_id}-${o.service_id}`} type="button" className="m-choice" disabled={unavailable}
                      data-active={slotId === o.slot_id && !unavailable} onClick={() => setSlotId(o.slot_id)} aria-pressed={slotId === o.slot_id}>
                      <span className="m-row-between">
                        <strong>{o.vendor_name}</strong>
                        {unavailable ? <span className="m-pill m-pill-danger">Tidak tersedia</span> : <span className="m-pill m-pill-ok">Rp {Number(o.unit_idr).toLocaleString("id-ID")}</span>}
                      </span>
                      <small>{o.city || "Indonesia"} · lead {o.lead_days} hari · sisa {o.remaining} pcs</small>
                      {unavailable ? (
                        <small style={{ color: "var(--m-warn)" }}>Alasan: {o.unavailable_reason}</small>
                      ) : (
                        <small>Estimasi tiba {o.etc_min_days}–{o.etc_max_days} hari · ongkir {fmtIdr(o.shipping_idr)}</small>
                      )}
                    </button>
                  )
                })}
              </div>
              {opts.rfq && <Alert kind="info">Jumlah ≥ 100 pcs: kandidat RFQ besar. Harga tetap mengikuti layanan vendor; tim dapat meminta penawaran khusus.</Alert>}
            </div>

            <div className="m-card m-stack">
              <div className="m-btn-row m-studio-actions">
                <button type="button" className="m-btn m-btn-primary m-btn-lg" disabled={quoting || saving} onClick={handleQuote}>
                  {quoting || saving ? "Menghitung harga…" : "Harga resmi & Pesan"}
                </button>
                <button type="button" className="m-btn" disabled={saving} onClick={() => saveDesign()}>
                  {saving ? "Menyimpan…" : "Simpan desain"}
                </button>
                {designId && <Link href={`/merch/studio/${designId}`} className="m-btn">Tautan desain</Link>}
              </div>
              <span className="m-small m-muted">
                Tombol harga menyimpan revisi terlebih dahulu lalu meminta penawaran resmi server (berlaku 15 menit). Tidak ada nominal harga yang dikirim dari browser.
              </span>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function PillLogo({ logo }: { logo: any }) {
  return (
    <span className="m-row" style={{ gap: 8 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/merch/assets/${logo.asset_id || logo.id}`} alt="Logo terunggah" style={{ width: 40, height: 40, objectFit: "contain", background: "#fff", borderRadius: 8, padding: 3 }} />
      <span className="m-small m-muted">Logo privat tersimpan</span>
    </span>
  )
}
