"use client"

import { useEffect, useState } from "react"
import { studioRoster, type StudioState } from "@/lib/merch/art/studio-state"
import { checkPlayers } from "@/lib/merch/roster-import"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"
import { api, fmtIdr } from "../../_ui"
import type { Update } from "./_studio"
import { MIN_ORDER_QTY } from "@/lib/merch/partner-rules"
import { PriceChoice, localPrice } from "./_price-choice"
import { NegotiationBox, PartnerList, SchedulePicker, priceOf, type Negotiation } from "./_partner-choice"

export interface VendorOptions {
  loading: boolean
  failed: boolean
  options: any[]
  selected: any | null
  choose: (slotId: string) => void
  rushDays: number | null
  setRushDays: (d: number | null) => void
  agreed: Negotiation | null
  setAgreed: (n: Negotiation | null) => void
  prices?: Record<string, number>
}

/** Pembuat yang siap untuk produk, jumlah, dan tujuan ini. Pilihan terbaik dari server terpilih otomatis. */
export function useVendorOptions({ product, qty, zone, neededBy, item, pkg, destination }: { product: string; qty: number; zone: string | null; neededBy?: string; item?: string; pkg?: string; destination?: { province: string; city: string } | null }): VendorOptions {
  const key = zone && qty > 0 && pkg ? `product=${encodeURIComponent(product)}&qty=${qty}&zone=${encodeURIComponent(zone)}&package=${encodeURIComponent(pkg)}&item=${encodeURIComponent(item || "atasan")}${neededBy ? `&neededBy=${neededBy}` : ""}` : ""
  const [result, setResult] = useState<{ key: string; options: any[]; failed: boolean; prices?: Record<string, number> }>({ key: "", options: [], failed: false })
  const [slot, setSlot] = useState("")
  const [rushDays, setRushDays] = useState<number | null>(null)
  const [agreed, setAgreed] = useState<Negotiation | null>(null)
  useEffect(() => {
    if (!key) return
    let cancelled = false
    const t = window.setTimeout(async () => {
      const r = await api(`/api/merch/options?${key}`)
      if (!cancelled) setResult({ key, options: r.ok ? (r.data.options || []) : [], failed: !r.ok, prices: r.ok ? r.data.catalog?.prices : undefined })
    }, 200)
    return () => { cancelled = true; window.clearTimeout(t) }
  }, [key])
  const estKey = destination?.province && destination.city && zone ? `province=${encodeURIComponent(destination.province)}&city=${encodeURIComponent(destination.city)}&item=${encodeURIComponent(item || "atasan")}&qty=${qty}` : ""
  const [est, setEst] = useState<{ key: string; e: any | null }>({ key: "", e: null })
  useEffect(() => {
    if (!estKey) return
    let cancelled = false
    const t = window.setTimeout(async () => {
      const r = await api(`/api/merch/shipping-estimate?${estKey}`)
      if (!cancelled) setEst({ key: estKey, e: r.ok ? r.data.estimate : null })
    }, 300)
    return () => { cancelled = true; window.clearTimeout(t) }
  }, [estKey])
  const estimate = estKey && est.key === estKey ? est.e : null
  const fresh = !!key && result.key === key
  const withEstimate = (o: any) => estimate ? { ...o, shipping_idr: estimate.idr, shipping_estimate: estimate } : o
  const options = (fresh ? result.options : []).map(withEstimate)
  const open = options.filter(o => !o.unavailable_reason && o.slot_id)
  return {
    loading: !!key && !fresh, failed: fresh && result.failed, options: open,
    selected: open.find(o => o.slot_id === slot) || open[0] || null,
    choose: (id: string) => { setSlot(id); setRushDays(null); setAgreed(null) },
    rushDays, setRushDays, agreed, setAgreed, prices: fresh ? result.prices : undefined,
  }
}

const cleanProvince = (name: string) => name.replace("Daerah Khusus Ibukota ", "DKI ").replace("Daerah Istimewa ", "DI ")

export function ShippingStep({ state, update, vendors, zone, qty, closed, joined }: {
  state: StudioState
  update: Update
  vendors: VendorOptions
  zone: string | null
  qty: number
  closed: boolean
  joined: boolean
}) {
  const v = vendors.selected
  return (
    <div className="st-body">
      {closed && (
        <div className={`m-alert ${joined ? "m-alert-ok" : "m-alert-info"}`} role="status">
          {joined
            ? "Siap, kamu akan dikabari lewat lonceng notifikasi saat pemesanan dibuka. Desain dan ukuranmu sudah tersimpan."
            : "Pemesanan segera dibuka. Simpan desain dan ukuranmu sekarang, nanti kami kabari begitu bisa dipesan. Belum ada yang perlu dibayar."}
        </div>
      )}
      <RosterReview state={state} qty={qty} />
      <PriceChoice state={state} update={update} prices={vendors.prices} chosen={vendors.selected ? { name: vendors.selected.vendor_name, unit: vendors.selected.unit_idr } : null} />
      <h2 className="m-h3">Dikirim atau diambil?</h2>
      <div className="m-field">
        <label htmlFor="st-pickup">Cara terima</label>
        <select id="st-pickup" className="m-select" value={state.pickup ? "ambil" : "kirim"} onChange={e => update(s => ({ ...s, pickup: e.target.value === "ambil" }))}>
          <option value="kirim">Kirim ke alamatku (ongkir ditambahkan)</option>
          <option value="ambil">Ambil sendiri di tempat mitra (tanpa ongkir)</option>
        </select>
      </div>
      {!state.pickup && <div className="st-two">
        <div className="m-field">
          <label htmlFor="st-prov">Provinsi</label>
          <select id="st-prov" className="m-select" value={state.province} onChange={e => update(s => ({ ...s, province: e.target.value, city: "" }))}>
            <option value="">Pilih provinsi</option>
            {PROVINCES.map(p => <option key={p.code} value={p.code}>{cleanProvince(p.name)}</option>)}
          </select>
        </div>
        <div className="m-field">
          <label htmlFor="st-city">Kota atau kabupaten</label>
          <select id="st-city" className="m-select" value={state.city} disabled={!state.province} onChange={e => update(s => ({ ...s, city: e.target.value }))}>
            <option value="">Pilih kota</option>
            {(REGENCIES[state.province] || []).map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>}
      <div className="m-field">
        <label htmlFor="st-needed">Perlu dipakai tanggal berapa? (boleh dikosongkan)</label>
        <input id="st-needed" type="date" className="m-input" value={state.neededBy || ""} min={new Date().toISOString().slice(0, 10)}
          onChange={e => update(s => ({ ...s, neededBy: e.target.value }))} />
        <span className="st-hint">Isi tanggal pertandingan atau turnamen. Mitra yang tidak sanggup tepat waktu tidak kami rekomendasikan.</span>
      </div>
      {!state.pkg && <p className="st-hint">Pilih paket bahan dulu supaya harga dan mitra muncul.</p>}
      {!zone && <p className="st-hint">Ongkir dan perkiraan tiba langsung muncul setelah kota dipilih. {closed ? "Boleh dilewati dulu." : "Alamat lengkap diisi saat membayar."}</p>}
      {vendors.loading && <p className="st-hint" role="status">Menghitung ongkir…</p>}
      {zone && !vendors.loading && !v && !closed && (
        <div className="m-alert m-alert-info" role="status">
          {vendors.failed ? "Ongkir belum bisa dihitung. Periksa koneksimu lalu pilih kotanya lagi."
            : qty < MIN_ORDER_QTY ? `Pesanan jersey minimal ${MIN_ORDER_QTY} pcs. Tambah jumlahnya dulu di langkah ukuran.`
            : `Belum ada pembuat yang siap untuk ${qty} jersey ${state.product}. Coba ubah jumlahnya, atau simpan desainmu dan cek lagi nanti.`}
        </div>
      )}
      {vendors.options.length > 0 && <PartnerList options={vendors.options} selectedSlot={v?.slot_id} onChoose={vendors.choose} />}
      {v && <SchedulePicker option={v} qty={qty} rushDays={vendors.rushDays} onRush={vendors.setRushDays} agreedUnit={vendors.agreed?.agreed_unit_idr ?? null} />}
      {v && !closed && <NegotiationBox option={v} qty={qty} onAgreed={vendors.setAgreed} pkg={state.pkg} item={state.item} />}
      {v && (() => {
        const lp = localPrice(state, qty, vendors.prices)
        const p = priceOf(v, qty, vendors.rushDays, vendors.agreed?.agreed_unit_idr ?? null, lp?.addons_idr ?? 0, state.pickup)
        return (
          <div className="m-card m-summary">
            <div className="m-summary-row"><span>{qty} jersey {state.product}</span><span>{fmtIdr(p.unit)}/jersey</span></div>
            {(lp?.lines || []).map(l => <div key={l.key} className="m-summary-row"><span>{l.label}</span><span>{fmtIdr(l.amount_idr)}</span></div>)}
            {p.rush > 0 && <div className="m-summary-row"><span>Biaya kilat 25%</span><span>{fmtIdr(p.rush)}</span></div>}
            <div className="m-summary-row"><span>{state.pickup ? "Ongkir" : `${v.shipping_estimate ? "Estimasi ongkir" : "Ongkir"} ke ${state.city}${v.shipping_estimate ? ` (${v.shipping_estimate.courier} ${v.shipping_estimate.service}, ${v.shipping_estimate.weight_kg} kg)` : ""}`}</span><span>{state.pickup ? "Ambil sendiri, Rp0" : v.shipping_idr > 0 ? `${v.shipping_estimate ? "±" : ""}${fmtIdr(v.shipping_idr)}` : "Dihitung sebelum bayar"}</span></div>
            {!state.pickup && <div className="m-summary-row"><span>Perkiraan tiba</span><span>{v.shipping_estimate?.etd ? `${v.shipping_estimate.etd} setelah dikirim` : `${v.etc_min_days} sampai ${v.etc_max_days} hari`}</span></div>}
            <div className="m-summary-row m-total"><span>{closed || v.shipping_estimate || (!state.pickup && !(v.shipping_idr > 0)) ? "Estimasi total" : "Total"}</span><span>{fmtIdr(p.total)}</span></div>
          </div>
        )
      })()}
      <p className="st-hint">Kamu akan melihat contoh dari pembuat dan menyetujuinya sebelum jersey diproduksi.</p>
    </div>
  )
}

/** Ringkasan terakhir sebelum bayar: jumlah per ukuran dan masalah yang masih tersisa. */
function RosterReview({ state, qty }: { state: StudioState; qty: number }) {
  const tally = new Map<string, number>()
  for (const r of studioRoster(state)) tally.set(r.size, (tally.get(r.size) || 0) + r.qty)
  const bad = state.mode === "names" ? checkPlayers(state.players).count : 0
  return (
    <div className="m-card rs-review">
      <strong>{state.art.team || "Timmu"}: {qty} jersey{state.mode === "invite" ? " (perkiraan)" : ""}</strong>
      {tally.size > 0 && (
        <ul aria-label="Jumlah per ukuran">
          {STANDARD_SIZE_ORDER.filter(z => tally.has(z)).map(z => <li key={z}>{z} <b>{tally.get(z)}</b></li>)}
        </ul>
      )}
      {bad > 0 && <p className="rs-issue" role="alert">Masih ada {bad} isian yang perlu dibetulkan. Kembali ke Daftar tim sebelum bayar.</p>}
      {state.mode === "names" && bad === 0 && <p className="st-hint">Tidak ada nomor ganda atau ukuran kosong. Jersey yang sudah dicetak salah tidak bisa dijual lagi, jadi lihat sekali lagi daftarnya.</p>}
    </div>
  )
}
const STANDARD_SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "3XL"]
