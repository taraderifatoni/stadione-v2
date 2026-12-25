"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Alert, NeedLogin, postJson, useMe } from "../../_ui"

const SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"]
interface Player { name: string; number: string; size: string }

/** Pesanan susulan 1 sampai 4 jersey: desain, mitra, dan tujuan kirim sama dengan pesanan awal. */
export default function FollowupPage() {
  const router = useRouter()
  const { me, loading } = useMe()
  const [players, setPlayers] = useState<Player[]>([{ name: "", number: "", size: "L" }])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  if (loading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk untuk memesan susulan" /></div>

  const set = (i: number, patch: Partial<Player>) => setPlayers(p => p.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  async function submit() {
    const orderId = new URLSearchParams(window.location.search).get("order") || ""
    if (!orderId) { setError("Pesanan awal tidak ditemukan. Buka lagi dari halaman pesanan."); return }
    setBusy(true); setError("")
    const roster = players.map(p => ({ name: p.name.trim(), number: p.number.trim(), size: p.size, qty: 1 }))
    const r = await postJson("/api/merch/quote", { followupOf: orderId, qty: players.length, roster })
    setBusy(false)
    if (!r.ok) { setError(r.data?.error || "Belum bisa dibuat. Coba lagi."); return }
    router.push(`/merch/checkout?quoteId=${r.data.quote.id}`)
  }
  return (
    <div className="m-wrap m-wrap-narrow m-stack">
      <h1 className="m-h2">Pesanan susulan</h1>
      <p className="m-muted">Desain, mitra pembuat, dan alamat kirim sama dengan pesanan awalmu. Pesan 1 sampai 4 jersey.</p>
      <div className="m-field">
        <label htmlFor="fu-n">Berapa jersey?</label>
        <select id="fu-n" className="m-select" value={players.length}
          onChange={e => setPlayers(p => Array.from({ length: Number(e.target.value) }, (_, i) => p[i] || { name: "", number: "", size: "L" }))}>
          {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} jersey</option>)}
        </select>
      </div>
      {players.map((p, i) => (
        <div key={i} className="m-card m-form-grid">
          <div className="m-field"><label htmlFor={`fu-nm-${i}`}>Nama di punggung (boleh kosong)</label>
            <input id={`fu-nm-${i}`} className="m-input" maxLength={16} value={p.name} onChange={e => set(i, { name: e.target.value })} /></div>
          <div className="m-field"><label htmlFor={`fu-no-${i}`}>Nomor</label>
            <input id={`fu-no-${i}`} className="m-input" inputMode="numeric" maxLength={3} value={p.number} onChange={e => set(i, { number: e.target.value.replace(/\D/g, "") })} /></div>
          <div className="m-field"><label htmlFor={`fu-sz-${i}`}>Ukuran</label>
            <select id={`fu-sz-${i}`} className="m-select" value={p.size} onChange={e => set(i, { size: e.target.value })}>
              {SIZES.map(z => <option key={z}>{z}</option>)}
            </select></div>
        </div>
      ))}
      {error && <Alert kind="error">{error}</Alert>}
      <button type="button" className="m-btn m-btn-primary m-btn-lg" disabled={busy} onClick={submit}>{busy ? "Sebentar…" : "Lihat harga susulan"}</button>
    </div>
  )
}
