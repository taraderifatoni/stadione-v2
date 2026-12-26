"use client"

import { useState } from "react"
import { fmtIdr } from "../_ui"

type Act = (body: Record<string, unknown>, okText: string, key?: string) => Promise<any>

const when = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso))

/** Pesanan baru yang sudah dibayar: mitra menerima atau menolak dalam 24 jam. */
export function DecisionCard({ order, fulfillment, vendorId, act, busy, payoutAmount }: {
  order: any; fulfillment: any; vendorId: string; act: Act; busy: string; payoutAmount?: number | null
}) {
  const [reason, setReason] = useState("")
  const snap = order.snapshot || {}
  const pending = fulfillment.decision === "pending"
  const receive = payoutAmount ?? null
  const days = fulfillment.promised_days
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Pesanan baru #{order.id.slice(0, 8)}</h2>
      <p>{snap?.design?.product || "Jersey"} · {snap?.qty || 0} pcs · harga jual {fmtIdr(order.total_idr)} · target {days} hari{days < 10 ? " (kilat)" : ""}</p>
      {receive != null && <p><strong>Kamu terima {fmtIdr(receive)}</strong> setelah pesanan selesai dan lewat masa pencairan.</p>}
      {pending ? (
        <>
          <p className="m-small m-muted">Jawab sebelum {when(fulfillment.decision_due_at)}. Hitungan {days} hari kerja mulai saat kamu menerima (jam 16.00 WIB atau lebih dihitung besok; Minggu dan tanggal merah tidak dihitung).</p>
          <div className="m-row" style={{ gap: 8 }}>
            <button type="button" className="m-btn m-btn-primary" disabled={!!busy}
              onClick={() => act({ action: "decide", vendorId, orderId: order.id, accept: true }, "Pesanan diterima. Janji tanggal siap sudah dihitung.", `dec:${order.id}`)}>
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
              onClick={() => act({ action: "decide", vendorId, orderId: order.id, accept: false, reason }, "Pesanan ditolak. Pembeli akan ditawari mitra pengganti.", `dec:${order.id}`)}>
              Tolak
            </button>
          </div>
        </>
      ) : (
        <p className="m-small m-muted">{fulfillment.decision === "declined" ? "Kamu menolak pesanan ini" : "Batas 24 jam lewat"}; pembeli akan ditawari mitra pengganti atau uang kembali.</p>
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
            <p><strong>{n.qty} jersey</strong> · harga jual {fmtIdr(n.list_unit_idr)} · ditawar {fmtIdr(n.offer_unit_idr)} (putaran {n.round} dari 2)</p>
            {n.offer_receive_idr != null && <p><strong>Kamu terima {fmtIdr(n.offer_receive_idr)}/jersey</strong> bila tawaran ini diterima (harga biasa: {fmtIdr(n.list_receive_idr)}).</p>}
            {n.status === "countered"
              ? <p className="m-small m-muted">Kamu membalas {fmtIdr(n.counter_unit_idr)}; menunggu pembeli sampai {when(n.answer_due_at)}.</p>
              : <p className="m-small m-muted">Jawab sebelum {when(n.answer_due_at)}. Biaya kilat tidak ikut ditawar.</p>}
            {n.status === "offered" && (
              <div className="m-row" style={{ gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="m-btn m-btn-primary" disabled={!!busy}
                  onClick={() => act({ action: "nego_answer", vendorId, id: n.id, answer: "accept" }, "Tawaran diterima.", `ng:${n.id}`)}>Terima (kamu terima {fmtIdr(n.offer_receive_idr ?? n.offer_unit_idr)})</button>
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
          <span className="m-small m-muted">Aturan Stadione: 10 hari kerja sejak kamu menerima pesanan.</span>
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

/** Kabari pembeli bila pesanan akan terlambat: pilih alasan dan tanggal baru. Pembeli menyetujui atau tidak. */
export function DelayNotice({ order, fulfillment, vendorId, act, busy }: { order: any; fulfillment: any; vendorId: string; act: Act; busy: string }) {
  const [reason, setReason] = useState("")
  const [on, setOn] = useState("")
  if (!fulfillment.ready_on || ["shipped", "delivered"].includes(fulfillment.production_state)) return null
  const base = new Date(`${String(fulfillment.ready_on).slice(0, 10)}T12:00:00Z`)
  const dates: string[] = []
  for (let i = 1; dates.length < 10 && i < 30; i++) {
    const d = new Date(base.getTime() + i * 86_400_000)
    if (d.getUTCDay() !== 0) dates.push(d.toISOString().slice(0, 10))
  }
  return (
    <div className="m-card m-stack">
      <strong>Akan terlambat?</strong>
      <p className="m-small m-muted">Kabari pembeli lebih awal. Bila pembeli setuju tanggal baru, tidak ada potongan. Bila tidak, potongan 5% per hari kerja terlambat (maksimal 25%) ditanggung mitra.</p>
      <div className="m-form-grid">
        <div className="m-field">
          <label htmlFor={`dr-${order.id}`}>Alasan</label>
          <select id={`dr-${order.id}`} className="m-select" value={reason} onChange={e => setReason(e.target.value)}>
            <option value="">Pilih alasan</option><option>Bahan terlambat datang</option><option>Antrean produksi padat</option>
            <option>Mesin atau alat bermasalah</option><option>Perlu perbaikan hasil cetak</option>
          </select>
        </div>
        <div className="m-field">
          <label htmlFor={`dd-${order.id}`}>Tanggal baru</label>
          <select id={`dd-${order.id}`} className="m-select" value={on} onChange={e => setOn(e.target.value)}>
            <option value="">Pilih tanggal</option>
            {dates.map(d => <option key={d} value={d}>{new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`))}</option>)}
          </select>
        </div>
      </div>
      <button type="button" className="m-btn" disabled={!!busy || !reason || !on}
        onClick={() => act({ action: "delay_notice", vendorId, orderId: order.id, newReadyOn: on, reason }, "Pemberitahuan terkirim ke pembeli.", `dl:${order.id}`)}>Kirim pemberitahuan</button>
    </div>
  )
}

const ITEM_ROWS = [["atasan", "Atasan saja"], ["setelan", "Atasan + celana pendek"], ["jaket", "Jaket"], ["jogger", "Jogger"], ["hoodie", "Hoodie"]] as const
const PKG_COLS = [["ekonomis", "Ekonomis"], ["standar", "Standar tim"], ["premium", "Premium"]] as const

/** Harga kesepakatan mitra per layanan, produk, dan paket. Mitra menerima harga ini penuh; harga jual ke pembeli ditampilkan di bawahnya. */
export function PartnerPrices({ services, prices, markupPct, refPrices, vendorId, act, busy }: {
  services: any[]; prices: any[]; markupPct: number; refPrices: Record<string, number>; vendorId: string
  act: (body: Record<string, unknown>, okText: string, key?: string) => Promise<any>; busy: string
}) {
  const sell = (p: number) => Math.ceil(Math.round(p * (100 + markupPct)) / 100 / 1000) * 1000
  const maxFor = (list: number) => { let p = Math.floor((list * 100) / (100 + markupPct)) + 1; while (p > 0 && sell(p) > list) p--; return p }
  const find = (sid: string, item: string, pkg: string) => prices.find(p => p.service_id === sid && p.item === item && p.package === pkg)?.price_idr as number | undefined
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Harga kesepakatan</h2>
      <p className="m-small m-muted">Isi harga yang kamu terima per jersey. Kamu menerima harga ini penuh. Pembeli melihat harga jualnya. Kosongkan bila belum melayani; sementara itu pembeli melihat daftar harga Stadione.</p>
      {services.length === 0 && <div className="m-empty">Tambahkan layanan dulu.</div>}
      {services.map(s => (
        <div key={s.id} className="m-stack" style={{ gap: 8 }}>
          <strong>{s.category} · {s.sku}</strong>
          <div style={{ overflowX: "auto" }}>
            <table className="m-table">
              <thead><tr><th>Produk</th>{PKG_COLS.map(([, l]) => <th key={l}>{l}</th>)}</tr></thead>
              <tbody>
                {ITEM_ROWS.map(([item, label]) => (
                  <tr key={item}>
                    <td>{label}</td>
                    {PKG_COLS.map(([pkg]) => {
                      const v = find(s.id, item, pkg)
                      const list = refPrices[`base.${item}.${pkg}`]
                      const over = v ? sell(v) > list : false
                      return (
                        <td key={pkg}>
                          <input type="number" inputMode="numeric" min={1000} step={1000} className="m-input" style={{ minWidth: 110 }}
                            defaultValue={v ?? ""} placeholder="Belum diisi" aria-label={`${label} ${pkg}`} disabled={!!busy}
                            onBlur={e => {
                              const raw = e.target.value.trim()
                              if ((raw === "" && v == null) || Number(raw) === v) return
                              void act({ action: "price_set", vendorId, serviceId: s.id, item, package: pkg, priceIdr: raw === "" ? null : Number(raw) }, "Harga disimpan.", `pp:${s.id}:${item}:${pkg}`)
                            }} />
                          <div className="m-small m-muted">{v ? `Dijual Rp${sell(v).toLocaleString("id-ID")}` : `Daftar Rp${list?.toLocaleString("id-ID")}`}</div>
                          {over && <div className="m-small" role="alert" style={{ color: "#8a1538" }}>Di atas daftar Stadione. Agar sesuai daftar, maksimal Rp{maxFor(list).toLocaleString("id-ID")}.</div>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}

const REPRINT_STEP: Record<string, { to: string; label: string; hint: string }> = {
  requested: { to: "making", label: "Mulai cetak ulang", hint: "Hasil mediasi: kesalahan ada di produksi. Cetak ulang tanpa biaya tambahan." },
  making: { to: "shipped", label: "Tandai sudah dikirim", hint: "Sedang dicetak ulang." },
  shipped: { to: "", label: "", hint: "Menunggu pembeli mengonfirmasi barang diterima. Pencairan dilepas setelah itu." },
}
/** Cetak ulang gratis dari hasil mediasi. */
export function PartnerReprints({ reprints, vendorId, act, busy }: {
  reprints: any[]; vendorId: string; act: (body: Record<string, unknown>, okText: string, key?: string) => Promise<any>; busy: string
}) {
  if (!reprints.length) return null
  return (
    <div className="m-card m-stack" style={{ marginBottom: 12 }}>
      <h2 className="m-h3" style={{ margin: 0 }}>Cetak ulang gratis ({reprints.length})</h2>
      {reprints.map(r => {
        const st = REPRINT_STEP[r.status]
        return (
          <div key={r.id} className="m-row-between" style={{ gap: 8, flexWrap: "wrap", borderTop: "1px solid #ddd", paddingTop: 8 }}>
            <div><strong>#{String(r.order_id).slice(0, 8)}</strong><div className="m-small m-muted">{st?.hint}{r.note ? ` Catatan: ${r.note}` : ""}</div></div>
            {st?.to && <button type="button" className="m-btn m-btn-primary" disabled={!!busy} onClick={() => act({ action: "reprint_advance", vendorId, id: r.id, to: st.to }, "Status cetak ulang diperbarui.", `rp:${r.id}`)}>{st.label}</button>}
          </div>
        )
      })}
    </div>
  )
}
