"use client"

import { useState } from "react"
import { fmtIdr } from "../_ui"

type Act = (body: Record<string, unknown>, okText: string, key?: string) => Promise<any>

const when = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso))

/** Pesanan baru yang sudah dibayar: mitra menerima atau menolak dalam 24 jam. */
export function DecisionCard({ order, fulfillment, vendorId, act, busy }: {
  order: any; fulfillment: any; vendorId: string; act: Act; busy: string
}) {
  const [reason, setReason] = useState("")
  const snap = order.snapshot || {}
  const pending = fulfillment.decision === "pending"
  const days = fulfillment.promised_days
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Pesanan baru #{order.id.slice(0, 8)}</h2>
      <p>{snap?.design?.product || "Jersey"} · {snap?.qty || 0} pcs · {fmtIdr(order.total_idr)} · target {days} hari{days < 10 ? " (kilat)" : ""}</p>
      {pending ? (
        <>
          <p className="m-small m-muted">Jawab sebelum {when(fulfillment.decision_due_at)}. Hitungan {days} hari mulai saat kamu menerima (jam 16.00 WIB atau lebih dihitung besok), siap diambil jam 10.00 WIB.</p>
          <div className="m-row" style={{ gap: 8 }}>
            <button type="button" className="m-btn m-btn-primary" disabled={!!busy}
              onClick={() => act({ action: "decide", vendorId, orderId: order.id, accept: true }, "Pesanan diterima. Tanggal siap sudah dihitung.", `dec:${order.id}`)}>
              Terima pesanan
            </button>
            <div className="m-field">
              <label htmlFor={`why-${order.id}`}>Alasan bila menolak</label>
              <select id={`why-${order.id}`} className="m-select" value={reason} onChange={e => setReason(e.target.value)}>
                <option value="">Pilih alasan</option>
                <option>Kapasitas penuh</option>
                <option>Bahan tidak tersedia</option>
                <option>Desain tidak bisa dikerjakan</option>
                <option>Waktu terlalu singkat</option>
              </select>
            </div>
            <button type="button" className="m-btn" disabled={!!busy || !reason}
              onClick={() => act({ action: "decide", vendorId, orderId: order.id, accept: false, reason }, "Pesanan ditolak dan dipindah ke mitra lain.", `dec:${order.id}`)}>
              Tolak
            </button>
          </div>
        </>
      ) : (
        <p className="m-small m-muted">{fulfillment.decision === "declined" ? "Kamu menolak pesanan ini" : "Batas 24 jam lewat"}; pesanan dipindah ke mitra lain.</p>
      )}
    </div>
  )
}

/** Tawaran harga masuk (pesanan 13 pcs ke atas). Harga terendah rahasia tidak ditampilkan ke pembeli. */
export function NegotiationInbox({ items, vendorId, act, busy }: { items: any[]; vendorId: string; act: Act; busy: string }) {
  const [pick, setPick] = useState<Record<string, string>>({})
  if (!items.length) return null
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Tawaran harga ({items.length})</h2>
      {items.map(n => {
        const mids: number[] = []
        for (let p = n.offer_unit_idr + 1000; p < n.list_unit_idr; p += 1000) mids.push(p)
        const counterOk = n.status === "offered" && n.round < 2 && mids.length > 0
        const sel = pick[n.id] || String(mids[Math.floor(mids.length / 2)] ?? "")
        return (
          <div key={n.id} className="m-stack" style={{ borderTop: "1px solid var(--m-line, #ddd)", paddingTop: 8 }}>
            <p><strong>{n.qty} jersey</strong> · harga daftar {fmtIdr(n.list_unit_idr)} · ditawar {fmtIdr(n.offer_unit_idr)} (putaran {n.round} dari 2)</p>
            {n.status === "countered"
              ? <p className="m-small m-muted">Kamu membalas {fmtIdr(n.counter_unit_idr)}; menunggu pembeli sampai {when(n.answer_due_at)}.</p>
              : <p className="m-small m-muted">Jawab sebelum {when(n.answer_due_at)}. Biaya kilat tidak ikut ditawar.</p>}
            {n.status === "offered" && (
              <div className="m-row" style={{ gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="m-btn m-btn-primary" disabled={!!busy}
                  onClick={() => act({ action: "nego_answer", vendorId, id: n.id, answer: "accept" }, "Tawaran diterima.", `ng:${n.id}`)}>Terima {fmtIdr(n.offer_unit_idr)}</button>
                {counterOk && (
                  <>
                    <select aria-label="Harga balasan" className="m-select" value={sel} onChange={e => setPick(p => ({ ...p, [n.id]: e.target.value }))}>
                      {mids.map(p => <option key={p} value={p}>{fmtIdr(p)}</option>)}
                    </select>
                    <button type="button" className="m-btn" disabled={!!busy}
                      onClick={() => act({ action: "nego_answer", vendorId, id: n.id, answer: "counter", counterUnitIdr: Number(sel) }, "Balasan terkirim.", `ng:${n.id}`)}>Balas harga ini</button>
                  </>
                )}
                <button type="button" className="m-btn" disabled={!!busy}
                  onClick={() => act({ action: "nego_answer", vendorId, id: n.id, answer: "decline" }, "Tawaran ditolak.", `ng:${n.id}`)}>Tolak</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Hari standar, kilat, dan batas nego, semuanya lewat pilihan. */
export function ScheduleSettings({ vendor, services, vendorId, act, busy }: {
  vendor: any; services: any[]; vendorId: string; act: Act; busy: string
}) {
  const std = Number(vendor.standard_days) || 10
  const rush = vendor.rush_min_days == null ? "" : String(vendor.rush_min_days)
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Jadwal dan nego</h2>
      <div className="m-form-grid">
        <div className="m-field">
          <label htmlFor="set-std">Pengerjaan standar</label>
          <select id="set-std" className="m-select" value={std} disabled={!!busy}
            onChange={e => act({ action: "vendor_update", vendorId, standard_days: Number(e.target.value) }, "Hari standar disimpan.", "set-std")}>
            {[7, 8, 9, 10, 12, 14, 21].map(d => <option key={d} value={d}>{d} hari</option>)}
          </select>
          <span className="m-small m-muted">Aturan Stadione: 10 hari sejak kamu menerima pesanan.</span>
        </div>
        <div className="m-field">
          <label htmlFor="set-rush">Pesanan kilat (+25%, 20 poin untukmu)</label>
          <select id="set-rush" className="m-select" value={rush} disabled={!!busy}
            onChange={e => act({ action: "vendor_update", vendorId, rush_min_days: e.target.value ? Number(e.target.value) : null }, "Pengaturan kilat disimpan.", "set-rush")}>
            <option value="">Tidak melayani kilat</option>
            {Array.from({ length: Math.max(0, std - 1) }, (_, i) => i + 1).slice(2).map(d => <option key={d} value={d}>Paling cepat {d} hari</option>)}
          </select>
        </div>
      </div>
      {services.length > 0 && <div className="m-label">Harga terendah nego per layanan (rahasia, tidak terlihat pembeli)</div>}
      {services.map(s => {
        const floor = s.floor_unit_idr as number | null
        const pct = floor ? Math.round((1 - floor / s.unit_idr) * 100) : 0
        return (
          <div key={s.id} className="m-field">
            <label htmlFor={`fl-${s.id}`}>{s.category} · {s.sku} · harga {fmtIdr(s.unit_idr)}</label>
            <select id={`fl-${s.id}`} className="m-select" value={floor ? String(Math.round(pct / 5) * 5) : ""} disabled={!!busy}
              onChange={e => {
                const v = e.target.value
                const next = v ? Math.floor((s.unit_idr * (100 - Number(v))) / 100 / 1000) * 1000 : null
                act({
                  action: "service_update", vendorId, id: s.id, category: s.category, sku: s.sku, unit_idr: s.unit_idr, moq: s.moq,
                  lead_days: s.lead_days, tiers: s.tiers || [], production_profile: s.production_profile || {}, size_chart: s.size_chart || {},
                  floor_unit_idr: next,
                }, "Batas nego disimpan.", `fl:${s.id}`)
              }}>
              <option value="">Tanpa batas: semua tawaran saya jawab sendiri</option>
              {[5, 10, 15, 20, 25].map(p => <option key={p} value={p}>Terima otomatis hingga {p}% di bawah harga</option>)}
            </select>
          </div>
        )
      })}
    </div>
  )
}
