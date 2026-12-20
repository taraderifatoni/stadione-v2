"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, KitPreview, designToKit,
  StatePill, LoginPrompt, randomKey, fileToDataUrl,
} from "../../_ui"

const DISPUTE_REASONS = ["Ukuran tidak sesuai", "Salah cetak", "Terlambat", "Barang rusak", "Lainnya"]

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>()
  const raw = params?.id
  const id = Array.isArray(raw) ? raw[0] : String(raw || "")
  const { notice, show } = useNotice()
  const [order, setOrder] = useState<any>(null)
  const [packet, setPacket] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [needLogin, setNeedLogin] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")

  const [disputeReason, setDisputeReason] = useState(DISPUTE_REASONS[0])
  const [disputeDetail, setDisputeDetail] = useState("")
  const [refundAmount, setRefundAmount] = useState("")
  const [refundReason, setRefundReason] = useState("")

  const load = useCallback(async () => {
    const r = await api(`/api/merch/orders/${id}`)
    if (!r.ok) {
      if (r.status === 401) setNeedLogin(true)
      else setError(r.data?.error || "Pesanan tidak ditemukan")
      setOrder(null)
    } else {
      setOrder(r.data.order)
      setError("")
      if (r.data.order?.state === "paid") {
        const p = await api(`/api/merch/orders/${id}/packet`)
        if (p.ok) setPacket(p.data.packet)
      }
    }
    setLoading(false)
  }, [id])

  useEffect(() => { load() }, [load])

  async function pay(partId: string) {
    setBusy("pay:" + partId)
    try {
      const r = await postJson("/api/merch/checkout", { orderId: id, partId })
      if (!r.ok) {
        setError(r.data?.error || "Checkout DOKU belum dapat dimulai")
        if (r.data?.state) await load()
        return
      }
      if (r.data.url) {
        show("ok", "Tautan pembayaran DOKU siap. Mengarahkan…")
        try { window.location.assign(r.data.url) } catch { /* ignore */ }
      } else {
        show("ok", "Porsi pembayaran sudah lunas.")
        await load()
      }
    } finally { setBusy("") }
  }

  async function orderAction(body: Record<string, unknown>, okText: string, busyKey: string) {
    setBusy(busyKey); setError("")
    try {
      const r = await postJson(`/api/merch/orders/${id}`, body)
      if (!r.ok) { setError(r.data?.error || "Aksi gagal"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function uploadProof(file: File) {
    setBusy("proof"); setError("")
    try {
      const dataUrl = await fileToDataUrl(file)
      const up = await postJson("/api/merch/assets", { data: dataUrl, filename: file.name || "proof", kind: "proof_image", licenseAttested: true })
      if (!up.ok) { setError(up.data?.error || "Gagal mengunggah proof"); return }
      await orderAction({ action: "proof_attach", assetId: up.data.asset.id }, "Proof terpasang.", "proof")
    } finally { setBusy("") }
  }

  async function reorder() {
    if (!order) return
    setBusy("reorder"); setError("")
    try {
      const body: Record<string, unknown> = {
        reorderOf: order.id, qty: order.qty, zone: order.shipping?.zone || order.design_preview?.shipping?.zone || "DIY",
        kind: order.kind || "single",
      }
      if (order.design_id) body.designId = order.design_id
      const r = await postJson("/api/merch/quote", body)
      if (!r.ok) { setError(r.data?.error || "Pesanan ulang tidak dapat dihitung"); return }
      window.location.href = `/merch/checkout?quoteId=${r.data.quote.id}`
    } finally { setBusy("") }
  }

  async function submitDispute(e: React.FormEvent) {
    e.preventDefault()
    await orderAction({ action: "dispute_open", reason: disputeReason, detail: disputeDetail }, "Sengketa dibuka. Payout vendor ditahan sampai diputuskan.", "dispute")
    setDisputeDetail("")
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(String(refundAmount).replace(/[^0-9]/g, ""))
    if (!Number.isSafeInteger(amount) || amount < 1) { setError("Nominal refund tidak valid"); return }
    if (refundReason.trim().length < 3) { setError("Alasan refund minimal 3 karakter"); return }
    const res = await orderAction({
      action: "refund_request", amount_idr: amount, reason: refundReason.trim(), idempotencyKey: randomKey("rf"),
    }, "Permintaan refund terkirim untuk ditinjau admin.", "refund")
    if (res) { setRefundAmount(""); setRefundReason("") }
  }

  if (loading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat pesanan…</div></div>
  if (needLogin) return <div className="m-wrap m-wrap-narrow"><LoginPrompt text="Masuk untuk melihat pesanan" /></div>
  if (!order) return <div className="m-wrap m-wrap-narrow"><Alert kind="error">{error || "Pesanan tidak ditemukan"}</Alert></div>

  const isBuyer = !!order.viewer?.is_buyer
  const paid = order.state === "paid" || order.state === "refunded"
  const fulf = order.fulfillment
  const canApproveProof = isBuyer && order.state === "paid" && fulf && ["accepted", "qc_failed"].includes(fulf.production_state)
  const remainingRefund = Math.max(0, Number(order.total_idr) - Number(order.refunded_idr || 0))

  return (
    <div className="m-wrap m-wrap-narrow">
      <div className="m-row-between" style={{ marginBottom: 10 }}>
        <div>
          <div className="m-kicker">Pesanan</div>
          <h1 className="m-h2" style={{ margin: "4px 0" }}>Detail pesanan</h1>
          <span className="m-small m-muted m-mono">ID {order.id}</span>
        </div>
        <div className="m-btn-row">
          <StatePill state={order.state} />
          <Link href="/merch/my" className="m-btn">Kembali ke akun</Link>
        </div>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
        <div className="m-stack">
          <div className="m-card m-stack">
            <div className="m-panel-title">
              <h2 className="m-h3">Ringkasan</h2>
              {order.invoice && <span className="m-pill m-pill-lime m-mono">{order.invoice}</span>}
            </div>
            {order.design_preview && (
              <div className="m-kit-stage" style={{ padding: 10 }}>
                <KitPreview spec={designToKit(order.design_preview, false)} />
              </div>
            )}
            <div className="m-summary">
              <div className="m-summary-row"><span>{order.product || "Produk"} · {order.qty} pcs</span><span>{order.unit_idr ? `${fmtIdr(order.unit_idr)}/pcs` : ""}</span></div>
              <div className="m-summary-row"><span>Subtotal</span><span>{fmtIdr(order.subtotal_idr)}</span></div>
              <div className="m-summary-row"><span>Ongkir</span><span>{fmtIdr(order.shipping_idr)}</span></div>
              {Number(order.sponsor_idr) > 0 && <div className="m-summary-row"><span>Subsidi sponsor</span><span>− {fmtIdr(order.sponsor_idr)}</span></div>}
              {Number(order.refunded_idr) > 0 && <div className="m-summary-row"><span>Sudah direfund</span><span>{fmtIdr(order.refunded_idr)}</span></div>}
              <div className="m-summary-row m-total"><span>Total</span><span>{fmtIdr(order.total_idr)}</span></div>
            </div>
            <div className="m-row" style={{ gap: 8 }}>
              {order.vendor?.name && <span className="m-pill">Vendor: {order.vendor.name}</span>}
              {order.shipping?.zone && <span className="m-pill">Zona {order.shipping.zone}</span>}
              {order.shipping?.carrier && <span className="m-pill">{order.shipping.carrier} {order.shipping.service}</span>}
              <span className="m-pill">Dibuat {fmtDate(order.created_at)}</span>
              {order.paid_at && <span className="m-pill m-pill-ok">Lunas {fmtDate(order.paid_at)}</span>}
            </div>
            {order.shipping_contact?.address && (
              <div className="m-card m-card-soft m-small">
                <strong>Penerima:</strong> {order.shipping_contact.name} · {order.shipping_contact.phone}<br />
                {order.shipping_contact.address}
              </div>
            )}
            <div className="m-btn-row">
              <button type="button" className="m-btn" disabled={busy === "reorder"} onClick={reorder}>
                {busy === "reorder" ? "Menghitung…" : "Pesan ulang (harga baru)"}
              </button>
              {paid && (
                <>
                  <a className="m-btn" href={`/api/merch/orders/${order.id}/packet`} target="_blank" rel="noreferrer">Paket produksi (JSON)</a>
                  <a className="m-btn" href={`/api/merch/orders/${order.id}/packet?format=csv`}>Unduh CSV</a>
                </>
              )}
            </div>
          </div>

          <div className="m-card m-stack">
            <div className="m-panel-title">
              <h2 className="m-h3">Porsi pembayaran</h2>
              <span className="m-pill">DOKU</span>
            </div>
            {!isBuyer && <Alert kind="info">Anda melihat pesanan ini sebagai pembayar porsi tertentu; rincian porsi lain disembunyikan.</Alert>}
            {(order.parts || []).map((p: any) => (
              <div key={p.id} className="m-card m-card-soft m-row-between" style={{ padding: 12 }}>
                <div>
                  <strong>{p.payer_label}</strong>
                  <div className="m-small m-muted">{fmtIdr(p.amount_idr)} {p.mine ? "· porsi Anda" : ""} {p.paid_at ? `· lunas ${fmtDate(p.paid_at)}` : ""}</div>
                </div>
                <div className="m-row">
                  <StatePill state={p.status} />
                  {p.status === "pending" && p.payable && order.state !== "expired" && (
                    <button type="button" className="m-btn m-btn-primary" disabled={busy === "pay:" + p.id} onClick={() => pay(p.id)}>
                      {busy === "pay:" + p.id ? "Menyiapkan…" : "Bayar via DOKU"}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {order.checkout_url && isBuyer && order.state === "pending" && (
              <p className="m-small m-muted" style={{ margin: 0 }}>Tautan pembayaran terakhir tersedia dari tombol Bayar sesuai porsi. Invoice kedaluwarsa akan direkonsiliasi otomatis oleh worker.</p>
            )}
          </div>
        </div>

        <div className="m-stack">
          <div className="m-card m-stack">
            <div className="m-panel-title">
              <h2 className="m-h3">Proof, produksi &amp; pengiriman</h2>
              {fulf?.production_state && <StatePill state={fulf.production_state} />}
            </div>
            {!order.fulfillment && <div className="m-empty">Fulfillment belum dibuat. Vendor membuatnya setelah pembayaran lunas penuh.</div>}
            {fulf && (
              <div className="m-summary">
                <div className="m-summary-row"><span>Status produksi</span><span>{fulf.production_state || "-"}</span></div>
                <div className="m-summary-row"><span>Proof disetujui</span><span>{fulf.proof_approved_at ? fmtDate(fulf.proof_approved_at) : "belum"}</span></div>
                <div className="m-summary-row"><span>Kurir / resi</span><span>{fulf.carrier || "-"} {fulf.tracking_no ? `· ${fulf.tracking_no}` : ""}</span></div>
                <div className="m-summary-row"><span>Dikirim</span><span>{fulf.shipped_at ? fmtDate(fulf.shipped_at) : "-"}</span></div>
                <div className="m-summary-row"><span>Diterima</span><span>{fulf.delivered_at ? fmtDate(fulf.delivered_at) : "-"}</span></div>
              </div>
            )}
            {isBuyer && order.state === "paid" && (
              <div className="m-stack">
                <div className="m-row">
                  <label className="m-btn" htmlFor="proof-file">{busy === "proof" ? "Mengunggah…" : "Unggah foto proof (pembeli)"}</label>
                  <input id="proof-file" type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }}
                    onChange={e => { const f = e.target.files?.[0]; if (f) uploadProof(f) }} />
                  <button type="button" className="m-btn m-btn-primary" disabled={!canApproveProof || busy === "approve"}
                    onClick={() => orderAction({ action: "proof_approve" }, "Proof disetujui. Paket produksi diregenerasi.", "approve")}>
                    {busy === "approve" ? "Menyimpan…" : "Setujui proof"}
                  </button>
                </div>
                {!canApproveProof && <span className="m-small m-muted">Tombol setujui proof aktif setelah vendor mengirim proof (tahap accepted) atau QC gagal.</span>}
              </div>
            )}
            {(order.qc || []).length > 0 && (
              <div>
                <div className="m-label" style={{ marginBottom: 6 }}>Checklist QC</div>
                <div className="m-row" style={{ gap: 8 }}>
                  {order.qc.map((q: any) => (
                    <span key={q.check_key} className={`m-pill ${q.passed ? "m-pill-ok" : "m-pill-danger"}`}>{q.check_key}: {q.passed ? "lulus" : "gagal"}</span>
                  ))}
                </div>
              </div>
            )}
            {packet && (
              <div className="m-card m-card-soft m-stack" style={{ gap: 6 }}>
                <strong className="m-small">Paket produksi</strong>
                <span className="m-small m-muted m-mono">checksum {String(packet.checksum || "").slice(0, 24)}…</span>
                {packet.blocked_reason && <Alert kind="info">Tertahan: {packet.blocked_reason}</Alert>}
              </div>
            )}
            {(order.events || []).length > 0 && (
              <div>
                <div className="m-label" style={{ marginBottom: 6 }}>Riwayat fulfillment</div>
                <div className="m-stack" style={{ gap: 6 }}>
                  {order.events.map((ev: any, i: number) => (
                    <div key={i} className="m-small">
                      <span className="m-muted">{fmtDate(ev.created_at)}</span> · {ev.from_state || "awal"} → {ev.to_state} · {ev.actor_role} {ev.note ? `· ${ev.note}` : ""}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {isBuyer && order.state === "paid" && (
            <>
              <div className="m-card m-stack">
                <h2 className="m-h3" style={{ margin: 0 }}>Ajukan refund</h2>
                <form className="m-stack" onSubmit={submitRefund}>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <label htmlFor="refund-amount">Nominal (maks {fmtIdr(remainingRefund)})</label>
                      <input id="refund-amount" className="m-input" inputMode="numeric" value={refundAmount} onChange={e => setRefundAmount(e.target.value)} placeholder="Contoh: 75000" />
                    </div>
                    <div className="m-field">
                      <label htmlFor="refund-reason">Alasan</label>
                      <input id="refund-reason" className="m-input" maxLength={500} value={refundReason} onChange={e => setRefundReason(e.target.value)} placeholder="Jelaskan singkat" />
                    </div>
                  </div>
                  <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "refund" || remainingRefund <= 0}>{busy === "refund" ? "Mengirim…" : "Minta refund"}</button></div>
                  <span className="m-small m-muted">Refund diputuskan admin; jika disetujui, pembayaran dikembalikan melalui DOKU dan terekam di buku besar terpisah.</span>
                </form>
              </div>

              <div className="m-card m-stack">
                <h2 className="m-h3" style={{ margin: 0 }}>Buka sengketa</h2>
                <form className="m-stack" onSubmit={submitDispute}>
                  <div className="m-choice-grid">
                    {DISPUTE_REASONS.map(r => (
                      <button key={r} type="button" className="m-choice" data-active={disputeReason === r} onClick={() => setDisputeReason(r)}>{r}</button>
                    ))}
                  </div>
                  <div className="m-field">
                    <label htmlFor="dispute-detail">Detail (opsional)</label>
                    <textarea id="dispute-detail" className="m-textarea" maxLength={1000} value={disputeDetail} onChange={e => setDisputeDetail(e.target.value)} />
                  </div>
                  <div><button type="submit" className="m-btn" disabled={busy === "dispute"}>{busy === "dispute" ? "Mengirim…" : "Buka sengketa"}</button></div>
                </form>
              </div>
            </>
          )}

          {(order.disputes || []).length > 0 && (
            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Sengketa</h2>
              {order.disputes.map((d: any) => (
                <div key={d.id} className="m-card m-card-soft m-stack" style={{ gap: 4, padding: 12 }}>
                  <div className="m-row-between"><strong className="m-small">{d.reason}</strong><StatePill state={d.status} /></div>
                  {d.detail && <span className="m-small m-muted">{d.detail}</span>}
                  {d.resolution && <span className="m-small">Resolusi: {d.resolution}</span>}
                  <span className="m-small m-muted">Dibuka {fmtDate(d.created_at)}</span>
                </div>
              ))}
            </div>
          )}

          {(order.refunds || []).length > 0 && (
            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Riwayat refund</h2>
              {order.refunds.map((r: any) => (
                <div key={r.id} className="m-card m-card-soft m-stack" style={{ gap: 4, padding: 12 }}>
                  <div className="m-row-between"><strong className="m-small">{fmtIdr(r.amount_idr)}</strong><StatePill state={r.status} /></div>
                  <span className="m-small m-muted">{r.reason}</span>
                  <span className="m-small m-muted">Diminta {fmtDate(r.created_at)} {r.decided_at ? `· diputuskan ${fmtDate(r.decided_at)}` : ""} {r.processed_at ? `· diproses ${fmtDate(r.processed_at)}` : ""}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
