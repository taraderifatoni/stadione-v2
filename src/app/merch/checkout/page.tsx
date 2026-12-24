"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StateMessage, StatePill } from "../_ui"

export default function CheckoutPage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [quoteId, setQuoteId] = useState("")
  const [orderId, setOrderId] = useState("")
  const [quote, setQuote] = useState<any>(null)
  const [order, setOrder] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [needLogin, setNeedLogin] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [payingPart, setPayingPart] = useState("")
  const [ship, setShip] = useState({ name: "", phone: "", address: "" })

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    setQuoteId(sp.get("quoteId") || "")
    setOrderId(sp.get("orderId") || "")
    if (sp.get("from") === "store") {
      show("ok", "Produk dari toko resmi berhasil dipilih! Lengkapi alamat pengiriman untuk menyelesaikan pesananmu.")
    }
  }, [show])

  useEffect(() => {
    if (me?.user?.name) setShip(s => s.name ? s : { ...s, name: me.user.name })
  }, [me])

  const loadOrder = useCallback(async (id: string) => {
    const r = await api(`/api/merch/orders/${id}`)
    if (!r.ok) {
      if (r.status === 401) setNeedLogin(true)
      else setError(r.data?.error || "Pesanan tidak ditemukan")
      setOrder(null); return
    }
    setOrder(r.data.order)
    setError("")
  }, [])

  useEffect(() => {
    if (meLoading) return
    if (!quoteId && !orderId) { setLoading(false); return }
    let cancelled = false
    ;(async () => {
      setLoading(true); setError(""); setNeedLogin(false)
      if (orderId) {
        await loadOrder(orderId)
      } else if (quoteId) {
        const r = await api(`/api/merch/quote?id=${encodeURIComponent(quoteId)}`)
        if (cancelled) return
        if (!r.ok) {
          if (r.status === 401) setNeedLogin(true)
          else setError(r.data?.error || "Penawaran tidak ditemukan")
        } else setQuote(r.data.quote)
      }
      if (!cancelled) setLoading(false)
    })()
    return () => { cancelled = true }
  }, [meLoading, quoteId, orderId, loadOrder])

  const destination: { city: string; province: string } | null = quote?.spec?.shipping?.destination || null

  async function createOrder() {
    setBusy(true); setError("")
    try {
      if (!ship.name.trim() || !ship.phone.trim() || !ship.address.trim()) {
        setError("Lengkapi nama penerima, nomor WhatsApp, dan alamat pengiriman.")
        return
      }
      // Kota sudah dipilih di studio dan menentukan ongkir, jadi ditempelkan ke alamat dari penawaran.
      const address = destination ? `${ship.address.trim()}, ${destination.city}, ${destination.province}` : ship.address
      const r = await postJson("/api/merch/orders", { quoteId, shipping: { ...ship, address } })
      if (!r.ok) {
        if (r.status === 401) setNeedLogin(true)
        else setError(r.data?.error || "Gagal membuat pesanan")
        return
      }
      if (r.data.existing) show("info", "Pesanan untuk penawaran ini sudah ada — melanjutkan pesanan.")
      else show("ok", "Pesanan berhasil dibuat! Lanjutkan pembayaran di bawah.")
      setQuote(null)
      setOrderId(r.data.orderId)
      window.history.replaceState(null, "", `/merch/checkout?orderId=${r.data.orderId}`)
      await loadOrder(r.data.orderId)
    } finally { setBusy(false) }
  }

  async function pay(partId: string) {
    setPayingPart(partId); setError("")
    try {
      const r = await postJson("/api/merch/checkout", { orderId: orderId || order?.id, partId })
      if (!r.ok) {
        if (r.status === 401) setNeedLogin(true)
        else setError(r.data?.error || "Pembayaran belum bisa dimulai. Coba lagi sebentar.")
        if (r.data?.state) await loadOrder(orderId || order.id)
        return
      }
      if (r.data.url) {
        show("ok", "Link pembayaran siap. Mengarahkan…")
        try { window.location.assign(r.data.url) } catch { /* popup blocker in test env */ }
      } else {
        show("ok", "Bagian pembayaran sudah lunas.")
        await loadOrder(orderId || order.id)
      }
    } finally { setPayingPart("") }
  }

  const roster: Array<{ name?: string; number?: string; size: string; qty: number }> = quote?.spec?.roster || []

  if (meLoading || loading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat checkout…</div></div>

  return (
    <div className="m-wrap m-wrap-narrow">
      <div className="m-kicker">Checkout</div>
      <h1 className="m-h2" style={{ margin: "6px 0 14px" }}>Konfirmasi &amp; pembayaran</h1>
      <NoticeView notice={notice} />
      {needLogin || (!me && (quoteId || orderId)) ? (
        <NeedLogin title="Masuk untuk melanjutkan checkout" />
      ) : !quoteId && !orderId ? (
        <StateMessage
          title="Belum ada penawaran yang dipilih"
          message="Mulai dari Studio untuk membuat penawaran resmi terlebih dahulu."
          actionHref="/merch/studio/new"
          actionLabel="Buka Studio"
        />
      ) : (
        <div className="m-stack">
          {error && !quote && !order ? (
            <StateMessage
              kind="error"
              title="Checkout tidak bisa dimuat"
              message={error}
              actionHref="/merch/studio/new"
              actionLabel="Buat penawaran baru"
            />
          ) : error ? (
            <Alert kind="error">{error}</Alert>
          ) : null}

          {quote && !order && (
            <>
              <div className="m-card m-stack">
                <div className="m-panel-title">
                  <h2 className="m-h3">Ringkasan penawaran</h2>
                  <span className="m-pill m-pill-lime">Berlaku s/d {fmtDate(quote.expires_at)}</span>
                </div>
                {quote.status !== "open" && <Alert kind="error">Penawaran berstatus {quote.status} dan tidak dapat dipesan. Buat penawaran baru di Studio.</Alert>}
                <div className="m-summary">
                  <div className="m-summary-row"><span>{quote.spec?.product || "Produk"} · {quote.qty} pcs</span><span>{fmtIdr(quote.unit_idr)}/pcs</span></div>
                  <div className="m-summary-row"><span>Subtotal</span><span>{fmtIdr(quote.subtotal_idr)}</span></div>
                  <div className="m-summary-row"><span>Ongkir {destination ? `ke ${destination.city}` : quote.spec?.shipping?.zone || ""}</span><span>{fmtIdr(quote.shipping_idr)}</span></div>
                  {Number(quote.sponsor_idr) > 0 && (
                    <div className="m-summary-row"><span>Subsidi sponsor</span><span>− {fmtIdr(quote.sponsor_idr)}</span></div>
                  )}
                  <div className="m-summary-row m-total"><span>Total tagihan</span><span>{fmtIdr(quote.total_idr)}</span></div>
                </div>
                <div className="m-row" style={{ gap: 8 }}>
                  <span className="m-pill">{quote.spec?.vendor?.name || "Vendor"}</span>
                  <span className="m-pill">{quote.spec?.shipping?.carrier} {quote.spec?.shipping?.service}</span>
                  <span className="m-pill">Dibuat {quote.spec?.vendor?.lead_days || "-"} hari</span>
                  {quote.spec?.sponsor && <span className="m-pill m-pill-lime">Sponsor: {quote.spec.sponsor.placement}</span>}
                </div>
                {roster.length > 0 && (
                  <details>
                    <summary className="m-label" style={{ cursor: "pointer", minHeight: 32 }}>Rincian ukuran ({quote.qty} jersey)</summary>
                    <div className="m-summary">
                      {roster.map((r, i) => (
                        <div key={i} className="m-summary-row">
                          <span>{[r.name, r.number && `#${r.number}`].filter(Boolean).join(" ") || "Tanpa nama"}</span><span>{r.size} × {r.qty}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
                {(quote.parts || []).length > 1 && <div>
                  <div className="m-label" style={{ marginBottom: 6 }}>Pembagian porsi pembayaran</div>
                  <div className="m-table-wrap">
                    <table className="m-table">
                      <thead><tr><th>Pembayar</th><th>Nominal</th></tr></thead>
                      <tbody>
                        {(quote.parts || []).map((p: any, i: number) => (
                          <tr key={p.part_key || i}>
                            <td>{p.payer_label}</td>
                            <td>{fmtIdr(p.amount_idr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>}
              </div>

              <div className="m-card m-stack">
                <h2 className="m-h3" style={{ margin: 0 }}>Data pengiriman</h2>
                <p className="m-small m-muted" style={{ margin: 0 }}>Isi data penerima di bawah. Ongkir sudah dihitung sesuai penawaran.</p>
                <div className="m-form-grid">
                  <div className="m-field">
                    <label htmlFor="ship-name">Nama penerima</label>
                    <input id="ship-name" className="m-input" autoComplete="name" maxLength={80} value={ship.name} onChange={e => setShip({ ...ship, name: e.target.value })} />
                  </div>
                  <div className="m-field">
                    <label htmlFor="ship-phone">Nomor WhatsApp</label>
                    <input id="ship-phone" className="m-input" inputMode="tel" autoComplete="tel" maxLength={20} value={ship.phone} onChange={e => setShip({ ...ship, phone: e.target.value })} placeholder="081234567890" />
                  </div>
                </div>
                <div className="m-field">
                  <label htmlFor="ship-address">{destination ? `Alamat di ${destination.city}, ${destination.province}` : "Alamat lengkap pengiriman"}</label>
                  <textarea id="ship-address" className="m-textarea" autoComplete="street-address" maxLength={destination ? 230 : 300} value={ship.address} onChange={e => setShip({ ...ship, address: e.target.value })} placeholder={destination ? "Jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kode pos" : "Jalan, nomor rumah, RT/RW, kelurahan, kota, kode pos"} />
                </div>
                <div className="m-row-between">
                  <span className="m-small m-muted">Total {fmtIdr(quote?.total_idr)}</span>
                  <button type="button" className="m-btn m-btn-primary m-btn-lg" disabled={busy || quote.status !== "open" || new Date(quote.expires_at).getTime() <= Date.now()} onClick={createOrder}>
                    {busy ? "Membuat pesanan…" : "Buat pesanan & pilih pembayaran"}
                  </button>
                </div>
              </div>
            </>
          )}

          {order && (
            <>
              <div className="m-card m-stack">
                <div className="m-panel-title">
                  <div>
                    <h2 className="m-h3">Pesanan {order.id.slice(0, 8)}…</h2>
                    <span className="m-small m-muted">Dibuat {fmtDate(order.created_at)} · {order.kind}</span>
                  </div>
                  <StatePill state={order.state} />
                </div>
                <div className="m-summary">
                  <div className="m-summary-row"><span>{order.product} · {order.qty} pcs</span><span>{order.unit_idr ? `${fmtIdr(order.unit_idr)}/pcs` : ""}</span></div>
                  <div className="m-summary-row"><span>Subtotal</span><span>{fmtIdr(order.subtotal_idr)}</span></div>
                  <div className="m-summary-row"><span>Ongkir</span><span>{fmtIdr(order.shipping_idr)}</span></div>
                  {Number(order.sponsor_idr) > 0 && <div className="m-summary-row"><span>Subsidi sponsor</span><span>− {fmtIdr(order.sponsor_idr)}</span></div>}
                  <div className="m-summary-row m-total"><span>Total</span><span>{fmtIdr(order.total_idr)}</span></div>
                </div>
              </div>

              <div className="m-card m-stack">
                <div className="m-panel-title">
                  <h2 className="m-h3">Pembayaran</h2>
                  <span className="m-pill">Bayar bagianmu: QRIS, e-wallet, atau transfer</span>
                </div>
                <p className="m-small m-muted" style={{ margin: 0 }}>
                  Setiap porsi memiliki invoice <span className="m-mono">SM-…</span> sendiri. Porsi yang ditautkan ke akun lain hanya dapat dibayar oleh akun tersebut.
                </p>
                <div className="m-stack" style={{ gap: 10 }}>
                  {(order.parts || []).map((p: any) => (
                    <div key={p.id} className="m-card m-card-soft m-row-between" style={{ padding: 12 }}>
                      <div>
                        <strong>{p.payer_label}</strong>
                        <div className="m-small m-muted">
                          {fmtIdr(p.amount_idr)} {p.mine ? "· porsi Anda" : ""} {p.paid_at ? `· lunas ${fmtDate(p.paid_at)}` : ""}
                        </div>
                      </div>
                      <div className="m-row">
                        <StatePill state={p.status} />
                        {p.status === "pending" && p.payable ? (
                          <button type="button" className="m-btn m-btn-primary" disabled={payingPart === p.id || order.state === "expired"} onClick={() => pay(p.id)}>
                            {payingPart === p.id ? "Menyiapkan…" : "Bayar sekarang"}
                          </button>
                        ) : p.status === "pending" ? (
                          <span className="m-small m-muted">Ditautkan ke pembayar lain</span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
                {order.state === "paid" && <Alert kind="ok">Pesanan sudah lunas penuh. Lanjut ke detail pesanan untuk melihat contoh desain dan proses produksi.</Alert>}
                {order.state === "expired" && <Alert kind="error">Pesanan kedaluwarsa dan jadwal produksi telah dilepas. Buat penawaran baru untuk memesan lagi.</Alert>}
                <div className="m-btn-row">
                  <Link href={`/merch/orders/${order.id}`} className="m-btn m-btn-primary">Buka detail pesanan →</Link>
                  <Link href="/merch/my" className="m-btn">Kembali ke akun</Link>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
