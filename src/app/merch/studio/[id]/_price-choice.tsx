"use client"

import { ITEMS, PACKAGES, EXTRA_TYPES, PRICE_TERMS, DEFAULT_PRICES, priceOrder, type PriceTable } from "@/lib/merch/price-list"
import { studioRoster, type StudioState } from "@/lib/merch/art/studio-state"
import { fmtIdr } from "../../_ui"

type Update = (fn: (s: StudioState) => StudioState) => void

/** Hitung di browser hanya untuk tampilan; harga resmi selalu dihitung ulang di server saat penawaran dibuat. */
export function localPrice(state: StudioState, qty: number, prices?: PriceTable) {
  if (!state.pkg || qty < 1) return null
  const sizes = studioRoster(state).flatMap(r => Array(r.qty).fill(r.size))
  while (sizes.length < qty) sizes.push("L")
  const extras = Object.entries(state.extras || {}).filter(([, n]) => n > 0).map(([type, spots]) => ({ type, spots }))
  const r = priceOrder({ item: state.item || "atasan", pkg: state.pkg, qty, sizes: sizes.slice(0, qty), sleeve: state.sleeve, collar: state.collar, extras }, prices || DEFAULT_PRICES)
  return r.error ? null : r
}

export function PriceChoice({ state, update, prices, chosen }: { state: StudioState; update: Update; prices?: PriceTable; chosen?: { name: string; unit: number } | null }) {
  const t = prices || DEFAULT_PRICES
  const item = state.item || "atasan"
  const canZip = item === "jaket" || item === "hoodie"
  return (
    <div className="st-field">
      <span className="st-label">Pilih bahan dan paket</span>
      <div className="m-field">
        <label htmlFor="st-item">Yang dipesan</label>
        <select id="st-item" className="m-select" value={item} onChange={e => update(s => ({ ...s, item: e.target.value, extras: e.target.value === "jaket" || e.target.value === "hoodie" ? s.extras : { ...s.extras, zip_waterproof: 0 } }))}>
          {ITEMS.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
        </select>
      </div>
      <div className="pc-list" role="group" aria-label="Paket bahan">
        {PACKAGES.map(p => (
          <button key={p.id} type="button" className="pc-card" aria-pressed={state.pkg === p.id} onClick={() => update(s => ({ ...s, pkg: p.id }))}>
            <span className="pc-top"><strong>{p.label}</strong></span>
            <span className="pc-row">{chosen && state.pkg === p.id
              ? <span>{fmtIdr(chosen.unit)}<small>/jersey di {chosen.name}</small></span>
              : <span><small>mulai </small>{fmtIdr(t[`base.${item}.${p.id}`] ?? 0)}<small>/jersey</small></span>}</span>
            <span className="pc-meta">Bahan: {p.fabrics}</span>
          </button>
        ))}
      </div>
      <p className="st-hint">Estimasi harga; angka final mengikuti mitra yang kamu pilih dan dikonfirmasi sebelum bayar. Belum termasuk ongkir.</p>
      <details>
        <summary className="st-hint" style={{ cursor: "pointer" }}>Tambahan (opsional)</summary>
        <div className="st-two" style={{ marginTop: 8 }}>
          {EXTRA_TYPES.filter(e => e.id !== "zip_waterproof" || canZip).map(e => (
            <div className="m-field" key={e.id}>
              <label htmlFor={`st-x-${e.id}`}>{e.label} ({fmtIdr(t[e.rule] ?? 0)}/jersey per titik)</label>
              <select id={`st-x-${e.id}`} className="m-select" value={state.extras?.[e.id] || 0} onChange={ev => update(s => ({ ...s, extras: { ...s.extras, [e.id]: Number(ev.target.value) } }))}>
                {(e.id === "zip_waterproof" ? [0, 1] : [0, 1, 2, 3]).map(n => <option key={n} value={n}>{n === 0 ? "Tidak" : `${n} titik`}</option>)}
              </select>
            </div>
          ))}
        </div>
      </details>
      <details>
        <summary className="st-hint" style={{ cursor: "pointer" }}>Syarat harga</summary>
        <ul className="st-hint">{PRICE_TERMS.map(x => <li key={x}>{x}</li>)}</ul>
      </details>
    </div>
  )
}
