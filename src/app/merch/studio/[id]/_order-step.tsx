"use client"

import { useEffect, useState } from "react"
import { estimateUnitIdr, STANDARD_SIZES } from "@/lib/merch/catalog"
import { MAX_ORDER_ROSTER_ROWS } from "@/lib/merch/order-roster"
import type { Player, RosterMode, StudioState } from "@/lib/merch/art/studio-state"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"
import { api, fmtIdr, Stepper } from "../../_ui"
import type { Update } from "./_studio"

const MODES: ReadonlyArray<{ id: RosterMode; label: string; hint: string }> = [
  { id: "sizes", label: "Tanpa nama", hint: "Cukup isi jumlah tiap ukuran." },
  { id: "names", label: "Nama per pemain", hint: "Tiap jersey punya nama, nomor, dan ukuran sendiri." },
  { id: "invite", label: "Pemain isi sendiri", hint: "Bagikan satu tautan, tiap pemain mengisi nama dan ukurannya." },
]

export function SizeStep({ state, update, setBack }: { state: StudioState; update: Update; setBack: (b: boolean) => void }) {
  const setPlayer = (i: number, p: Partial<Player>) =>
    update(s => ({ ...s, players: s.players.map((x, j) => (j === i ? { ...x, ...p } : x)) }))
  const addPlayer = () => update(s => {
    const last = s.players[s.players.length - 1]
    const used = new Set(s.players.map(p => p.number))
    let n = Number(last?.number || 0) + 1
    while (used.has(String(n))) n++
    return { ...s, players: [...s.players, { name: "", number: last?.number ? String(Math.min(999, n)) : "", size: last?.size || "L" }] }
  })
  return (
    <div className="st-body">
      <h2 className="m-h3">Berapa dan ukuran apa?</h2>
      <div className="st-modes" role="group" aria-label="Cara mengisi ukuran">
        {MODES.map(m => (
          <button key={m.id} type="button" aria-pressed={state.mode === m.id} onClick={() => { setBack(m.id === "names"); update(s => ({ ...s, mode: m.id })) }}>
            <strong>{m.label}</strong><span>{m.hint}</span>
          </button>
        ))}
      </div>

      {state.mode === "sizes" && (
        <ul className="st-sizes">
          {STANDARD_SIZES.map(z => (
            <li key={z}>
              <b>{z}</b>
              <Stepper ariaLabel={`Jumlah ukuran ${z}`} value={state.sizes[z] || 0} min={0} max={2000}
                onChange={n => update(s => ({ ...s, sizes: { ...s.sizes, [z]: n } }))} />
            </li>
          ))}
        </ul>
      )}

      {state.mode === "names" && (
        <>
          <ul className="st-players">
            {state.players.map((p, i) => (
              <li key={i}>
                <input className="m-input" aria-label={`Nama pemain ${i + 1}`} placeholder={`Nama ${i + 1}`} maxLength={16} value={p.name}
                  onChange={e => setPlayer(i, { name: e.target.value.toUpperCase().replace(/[^A-Z0-9 .'-]/g, "") })} />
                <input className="m-input" aria-label={`Nomor pemain ${i + 1}`} placeholder="No" inputMode="numeric" maxLength={3} value={p.number}
                  onChange={e => setPlayer(i, { number: e.target.value.replace(/\D/g, "") })} />
                <select className="m-select" aria-label={`Ukuran pemain ${i + 1}`} value={p.size} onChange={e => setPlayer(i, { size: e.target.value })}>
                  {STANDARD_SIZES.map(z => <option key={z}>{z}</option>)}
                </select>
                <button type="button" aria-label={`Hapus pemain ${i + 1}`} disabled={state.players.length === 1}
                  onClick={() => update(s => ({ ...s, players: s.players.filter((_, j) => j !== i) }))}>×</button>
              </li>
            ))}
          </ul>
          <button type="button" className="m-btn m-btn-block" disabled={state.players.length >= MAX_ORDER_ROSTER_ROWS} onClick={addPlayer}>Tambah pemain</button>
          <p className="st-hint">Kalau pemainnya banyak, pilih Pemain isi sendiri supaya kamu tidak mengetik semuanya.</p>
        </>
      )}

      {state.mode === "invite" && (
        <div className="st-box">
          <h2>Kira-kira berapa jersey?</h2>
          <Stepper ariaLabel="Perkiraan jumlah jersey" value={state.inviteQty} min={1} max={10000}
            onChange={n => update(s => ({ ...s, inviteQty: n }))}
            chips={[12, 18, 24, 50].map(v => ({ value: v, label: `${v} jersey` }))} />
          <p className="st-hint">Setelah tim dibuat, kamu dapat tautan untuk dibagikan. Tujuan kirim diatur di halaman tim setelah semua pemain mengisi.</p>
        </div>
      )}
      <p className="st-hint">
        Makin banyak makin hemat: 12 jersey sekitar {fmtIdr(estimateUnitIdr({ product: state.product, sleeve: state.sleeve, qty: 12 }))} per jersey, 24 jersey sekitar {fmtIdr(estimateUnitIdr({ product: state.product, sleeve: state.sleeve, qty: 24 }))}.
      </p>
    </div>
  )
}

export interface VendorOptions {
  loading: boolean
  failed: boolean
  options: any[]
  selected: any | null
  choose: (slotId: string) => void
}

/** Pembuat yang siap untuk produk, jumlah, dan tujuan ini. Pilihan terbaik dari server terpilih otomatis. */
export function useVendorOptions({ product, qty, zone }: { product: string; qty: number; zone: string | null }): VendorOptions {
  const key = zone && qty > 0 ? `product=${encodeURIComponent(product)}&qty=${qty}&zone=${encodeURIComponent(zone)}` : ""
  const [result, setResult] = useState<{ key: string; options: any[]; failed: boolean }>({ key: "", options: [], failed: false })
  const [slot, setSlot] = useState("")
  useEffect(() => {
    if (!key) return
    let cancelled = false
    const t = window.setTimeout(async () => {
      const r = await api(`/api/merch/options?${key}`)
      if (!cancelled) setResult({ key, options: r.ok ? (r.data.options || []) : [], failed: !r.ok })
    }, 200)
    return () => { cancelled = true; window.clearTimeout(t) }
  }, [key])
  const fresh = !!key && result.key === key
  const options = fresh ? result.options : []
  const open = options.filter(o => !o.unavailable_reason && o.slot_id)
  return {
    loading: !!key && !fresh, failed: fresh && result.failed, options: open,
    selected: open.find(o => o.slot_id === slot) || open[0] || null, choose: setSlot,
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
      <h2 className="m-h3">Dikirim ke mana?</h2>
      <div className="st-two">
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
      </div>
      {!zone && <p className="st-hint">Ongkir dan perkiraan tiba langsung muncul setelah kota dipilih. {closed ? "Boleh dilewati dulu." : "Alamat lengkap diisi saat membayar."}</p>}
      {vendors.loading && <p className="st-hint" role="status">Menghitung ongkir…</p>}
      {zone && !vendors.loading && !v && !closed && (
        <div className="m-alert m-alert-info" role="status">
          {vendors.failed ? "Ongkir belum bisa dihitung. Periksa koneksimu lalu pilih kotanya lagi."
            : `Belum ada pembuat yang siap untuk ${qty} jersey ${state.product}. Coba ubah jumlahnya, atau simpan desainmu dan cek lagi nanti.`}
        </div>
      )}
      {v && (
        <div className="m-card m-summary">
          <div className="m-summary-row"><span>{qty} jersey {state.product}</span><span>{fmtIdr(v.unit_idr)}/jersey</span></div>
          <div className="m-summary-row"><span>Ongkir ke {state.city}</span><span>{fmtIdr(v.shipping_idr)}</span></div>
          <div className="m-summary-row"><span>Perkiraan tiba</span><span>{v.etc_min_days} sampai {v.etc_max_days} hari</span></div>
          <div className="m-summary-row m-total"><span>{closed ? "Perkiraan total" : "Total"}</span><span>{fmtIdr(v.total_idr)}</span></div>
        </div>
      )}
      {vendors.options.length > 1 && (
        <div className="st-field">
          <span className="st-label">Pembuat jersey</span>
          <div className="st-modes" role="group" aria-label="Pembuat jersey">
            {vendors.options.slice(0, 4).map(o => (
              <button key={o.slot_id} type="button" aria-pressed={o.slot_id === v?.slot_id} onClick={() => vendors.choose(o.slot_id)}>
                <strong>{o.vendor_name}</strong><span>{o.city ? `${o.city}, ` : ""}{fmtIdr(o.total_idr)}, tiba {o.etc_min_days} sampai {o.etc_max_days} hari</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="st-hint">Kamu akan melihat contoh dari pembuat dan menyetujuinya sebelum jersey diproduksi.</p>
    </div>
  )
}
