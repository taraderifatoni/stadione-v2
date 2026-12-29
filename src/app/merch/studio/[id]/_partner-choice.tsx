"use client"

import { useCallback, useEffect, useState } from "react"
import { canNegotiate, rushFee } from "@/lib/merch/partner-rules"
import { api, fmtIdr, postJson } from "../../_ui"

const fmtDay = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" }).format(new Date(iso))
const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso))

export interface Negotiation {
  id: string; slot_id: string; qty: number; list_unit_idr: number; offer_unit_idr: number
  counter_unit_idr: number | null; agreed_unit_idr: number | null; round: number
  status: "offered" | "countered" | "accepted" | "declined" | "expired" | "used"
  answer_due_at: string; locked_until: string | null
}

/** Harga satu jersey, total, dan tanggal untuk pilihan mitra, dengan nego dan kilat yang berlaku. */
export function priceOf(o: any, qty: number, rushDays: number | null, agreedUnit: number | null, addons = 0, pickup = false) {
  const unit = agreedUnit ?? Number(o.unit_idr)
  const subtotal = unit * qty
  const rush = rushDays ? rushFee(subtotal + addons).total : 0
  const shipping = pickup ? 0 : Number(o.shipping_idr)
  return { unit, subtotal, addons, rush, shipping, total: subtotal + addons + shipping + rush }
}

/** Mitra rekomendasi di atas, mitra lain di bawahnya. Pembeli tinggal memilih. */
export function PartnerList({ options, selectedSlot, onChoose }: {
  options: any[]; selectedSlot: string | undefined; onChoose: (slotId: string) => void
}) {
  if (options.length < 1) return null
  return (
    <div className="st-field">
      <span className="st-label">Mitra pembuat jersey</span>
      <div className="pc-list" role="group" aria-label="Mitra pembuat jersey">
        {[...options.slice(0, 10)].sort((x, y) => Number(y.meets_date !== false) - Number(x.meets_date !== false)).map(o => {
          const late = o.meets_date === false
          const note = late ? (o.meets_date_with_rush ? "Tiba sebelum tanggal mainmu hanya dengan kilat" : "Tidak sanggup sebelum tanggal mainmu") : o.recommended ? (o.recommend_reason || "Paling cocok untuk pesananmu") : ""
          return (
            <button key={o.slot_id} type="button" className={`pc-card${late && !o.meets_date_with_rush ? " pc-dim" : ""}`} aria-pressed={o.slot_id === selectedSlot} onClick={() => onChoose(o.slot_id)}>
              <span className="pc-top">
                <strong>{o.vendor_name}</strong>
                {o.recommended && <em className="pc-badge">Direkomendasikan</em>}
              </span>
              <span className="pc-meta">
                {o.city ? `${o.city} · ` : ""}{Number(o.qc_pass_rate) > 0 ? `${Math.round(Number(o.qc_pass_rate))}% lolos cek` : "Mitra baru"}
              </span>
              <span className="pc-row">
                <span>{fmtIdr(o.unit_idr)}<small>/jersey</small></span>
                {o.ready_estimate && <span>Siap {fmtDay(o.ready_estimate)}</span>}
              </span>
              {note && <span className="pc-note">{note}</span>}
            </button>
          )
        })}
      </div>
      <p className="st-hint">Estimasi harga per jersey, belum termasuk ongkir. Angka final dikonfirmasi sebelum kamu membayar.</p>
    </div>
  )
}

/** Pilihan jadwal: standar atau kilat bila mitra melayani. Biaya kilat 25% dari nilai pesanan dan tidak bisa ditawar. */
export function SchedulePicker({ option, qty, rushDays, onRush, agreedUnit }: {
  option: any; qty: number; rushDays: number | null; onRush: (d: number | null) => void; agreedUnit: number | null
}) {
  const std = Number(option.standard_days) || 10
  const min = option.rush_min_days == null ? null : Number(option.rush_min_days)
  const days: number[] = []
  if (min != null) for (let d = min; d < std; d++) days.push(d)
  const base = (agreedUnit ?? Number(option.unit_idr)) * qty
  return (
    <div className="st-field">
      <span className="st-label">Kapan jadi?</span>
      <div className="st-hint">
        Perkiraan siap diambil <strong>{fmtDay(option.ready_estimate)}</strong>.{" "}
        <details style={{ display: "inline" }}>
          <summary style={{ display: "inline", cursor: "pointer", textDecoration: "underline" }}>Cara hitungnya</summary>
          Standar {std} hari kerja sejak mitra menerima pesanan, Minggu dan tanggal merah tidak dihitung (diterima sebelum 16.00 WIB dihitung hari itu juga). Tanggal pasti muncul begitu mitra menerima, dan bisa lebih cepat. Waktu kirim belum termasuk.
        </details>
      </div>
      {days.length > 0 && (
        <div className="m-field">
          <label htmlFor="st-rush">Perlu lebih cepat?</label>
          <select id="st-rush" className="m-select" value={rushDays ?? ""} onChange={e => onRush(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Standar {std} hari</option>
            {days.map(d => <option key={d} value={d}>Kilat {d} hari (+{fmtIdr(rushFee(base).total)})</option>)}
          </select>
        </div>
      )}
      {rushDays && <p className="st-hint">Biaya kilat 25% dari harga jersey. Tetap tidak bisa ditawar.</p>}
    </div>
  )
}

/** Tawar harga untuk 13 jersey ke atas. Pilihan potongan lewat daftar, tanpa mengetik angka. */
export function NegotiationBox({ option, qty, onAgreed, pkg = "standar", item = "atasan" }: { option: any; qty: number; onAgreed: (n: Negotiation | null) => void; pkg?: string; item?: string }) {
  const [n, setN] = useState<Negotiation | null>(null)
  const [pct, setPct] = useState("10")
  const [finalPick, setFinalPick] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const slot = option?.slot_id as string
  const list = Number(option?.unit_idr)

  const fetchMine = useCallback(async (): Promise<Negotiation | null> => {
    if (!slot) return null
    const r = await api(`/api/merch/negotiate?slotId=${slot}`)
    return (((r.ok && r.data?.negotiations) || []) as Negotiation[]).find(x => x.qty === qty && !["declined", "expired", "used"].includes(x.status)) || null
  }, [slot, qty])
  const apply = useCallback((mine: Negotiation | null) => {
    setN(mine)
    onAgreed(mine && mine.status === "accepted" ? mine : null)
  }, [onAgreed])
  const load = useCallback(async () => apply(await fetchMine()), [fetchMine, apply])

  useEffect(() => {
    let live = true
    void fetchMine().then(m => { if (live) apply(m) })
    return () => { live = false }
  }, [fetchMine, apply])
  useEffect(() => {
    if (!n || !["offered", "countered"].includes(n.status)) return
    const t = window.setInterval(() => void load(), 20000)
    return () => window.clearInterval(t)
  }, [n, load])

  if (!canNegotiate(qty) || !option) return null
  const priceAt = (p: number) => Math.round((list * (100 - p)) / 100 / 1000) * 1000
  async function send(body: Record<string, unknown>) {
    setBusy(true); setMsg("")
    const r = await postJson("/api/merch/negotiate", body)
    setBusy(false)
    if (!r.ok) setMsg(r.data?.error || "Belum berhasil. Coba lagi.")
    await load()
  }
  const between: number[] = []
  if (n?.status === "countered" && n.counter_unit_idr) {
    for (let p = n.offer_unit_idr + 1000; p < n.counter_unit_idr; p += 1000) between.push(p)
  }
  return (
    <div className="m-card" style={{ padding: 14 }}>
      <strong>Pesan banyak? Tawar harganya</strong>
      <p className="st-hint">Untuk {qty} jersey kamu bisa menawar harga per jersey. Mitra menerima, membalas, atau menolak dalam 24 jam. Biaya kilat tidak ikut ditawar.</p>
      {!n && (
        <div className="m-field">
          <label htmlFor="nego-pct">Tawaranmu per jersey</label>
          <select id="nego-pct" className="m-select" value={pct} onChange={e => setPct(e.target.value)}>
            {[5, 10, 15, 20, 25].map(p => <option key={p} value={p}>{fmtIdr(priceAt(p))} (lebih murah {p}%)</option>)}
          </select>
          <button type="button" className="m-btn m-btn-primary" disabled={busy} onClick={() => send({ action: "offer", slotId: slot, qty, package: pkg, item, offerUnitIdr: priceAt(Number(pct)) })}>
            {busy ? "Mengirim…" : "Kirim tawaran"}
          </button>
        </div>
      )}
      {n?.status === "offered" && <p role="status">Tawaran {fmtIdr(n.offer_unit_idr)}/jersey terkirim. Menunggu jawaban mitra sampai {fmtTime(n.answer_due_at)}.</p>}
      {n?.status === "countered" && (
        <div role="status">
          <p>Mitra membalas {fmtIdr(n.counter_unit_idr || 0)}/jersey.</p>
          <button type="button" className="m-btn m-btn-primary" disabled={busy} onClick={() => send({ action: "accept_counter", id: n.id })}>Terima {fmtIdr(n.counter_unit_idr || 0)}</button>
          {n.round < 2 && between.length > 0 && (
            <div className="m-field">
              <label htmlFor="nego-final">Atau tawar sekali lagi (terakhir)</label>
              <select id="nego-final" className="m-select" value={finalPick || String(between[Math.floor(between.length / 2)])} onChange={e => setFinalPick(e.target.value)}>
                {between.map(p => <option key={p} value={p}>{fmtIdr(p)}</option>)}
              </select>
              <button type="button" className="m-btn" disabled={busy} onClick={() => send({ action: "final_offer", id: n.id, offerUnitIdr: Number(finalPick || between[Math.floor(between.length / 2)]) })}>Kirim tawaran akhir</button>
            </div>
          )}
          <button type="button" className="m-btn" disabled={busy} onClick={() => send({ action: "cancel", id: n.id })}>Batalkan nego</button>
        </div>
      )}
      {n?.status === "accepted" && n.locked_until && (
        <p role="status">Harga disepakati {fmtIdr(n.agreed_unit_idr || 0)}/jersey. Berlaku sampai {fmtTime(n.locked_until)}, pesan sebelum itu.</p>
      )}
      {msg && <p className="rs-issue" role="alert">{msg}</p>}
    </div>
  )
}
