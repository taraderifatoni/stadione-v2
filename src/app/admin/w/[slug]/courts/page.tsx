"use client"

import { useEffect, useState } from "react"
import { useVenue } from "../layout"
import { C } from "@/lib/design"
import PayoutForm from "@/components/partner/PayoutForm"
import SetupChecklist from "@/components/partner/SetupChecklist"
import type { SetupProgress } from "@/lib/partner/checklist"
import {
  ADMIN_INPUT_STYLE, ADMIN_LABEL_STYLE, ADMIN_PRIMARY_BTN_STYLE, AdminErrorBanner, AdminLoadingState,
} from "@/components/admin/AdminUI"

const COURT_TYPES: [string, string][] = [
  ["futsal", "Futsal"], ["basketball", "Basket"], ["badminton", "Badminton"], ["tennis", "Tenis"],
  ["volleyball", "Voli"], ["pingpong", "Tenis meja"], ["squash", "Skuas"], ["pickleball", "Pickleball"],
]
const PRICES: number[] = [
  ...Array.from({ length: 57 }, (_, i) => 20000 + i * 5000), // 20.000 sampai 300.000
  ...Array.from({ length: 14 }, (_, i) => 350000 + i * 50000), // 350.000 sampai 1.000.000
]
const HOURS = Array.from({ length: 18 }, (_, i) => `${String(6 + i).padStart(2, "0")}:00`)
const rp = (n: number | null) => (n ? `Rp${n.toLocaleString("id-ID")}` : "Belum diatur")

interface Court { id: string; name: string; typeLabel: string; active: boolean; weekday: number | null; weekend: number | null }
interface Snapshot { hours: { open: string; close: string } | null; courts: Court[]; progress: SetupProgress }

const card = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginBottom: 16 } as const

function PriceSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <select id={id} style={ADMIN_INPUT_STYLE} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Pilih harga</option>
      {PRICES.map((p) => <option key={p} value={p}>{rp(p)} / jam</option>)}
    </select>
  )
}

export default function CourtsPage() {
  const ctx = useVenue()
  const venueId = ctx?.venue.id
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState("08:00")
  const [close, setClose] = useState("22:00")
  const [name, setName] = useState("")
  const [type, setType] = useState("futsal")
  const [weekday, setWeekday] = useState("")
  const [weekend, setWeekend] = useState("")
  const [edit, setEdit] = useState<{ id: string; weekday: string; weekend: string } | null>(null)

  useEffect(() => {
    if (!venueId) return
    fetch(`/api/venue/setup?venueId=${venueId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((d: Snapshot) => {
        setSnap(d)
        if (d.hours) { setOpen(d.hours.open); setClose(d.hours.close) }
      })
      .catch(() => setError("Gagal memuat data lapangan."))
  }, [venueId])

  async function send(body: Record<string, unknown>, ok: string) {
    setBusy(true); setError(""); setMsg("")
    const r = await fetch("/api/venue/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ venueId, ...body }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setError(d.error || "Gagal menyimpan."); return false }
    setSnap({ hours: d.hours, courts: d.courts, progress: d.progress }); setMsg(ok)
    return true
  }

  if (!ctx) return null
  const firstTime = !!snap && snap.courts.length === 0
  if (!snap) return <div style={{ padding: 16 }}>{error ? <AdminErrorBanner message={error} /> : <AdminLoadingState label="Memuat lapangan…" count={3} />}</div>

  return (
    <div style={{ padding: 16, maxWidth: 1040 }}>
      <style>{`.cp-grid{display:grid;gap:0}.cp-side{margin-bottom:16px}@media(min-width:960px){.cp-grid{grid-template-columns:minmax(0,1fr) 320px;column-gap:20px}.cp-main{grid-column:1;grid-row:1}.cp-side{grid-column:2;grid-row:1;position:sticky;top:16px;align-self:start}}`}</style>
      {error && <AdminErrorBanner message={error} />}
      {msg && <div role="status" style={{ background: C.successBg, color: "#4CAF50", padding: "10px 14px", borderRadius: 10, fontSize: 13, marginBottom: 12 }}>{msg}</div>}
      <div className="cp-grid">
      <div className="cp-side"><SetupChecklist progress={snap.progress} compact={firstTime} /></div>
      <div className="cp-main">
      {firstTime && (
        <p style={{ fontSize: 13, color: C.textSec, margin: "0 0 12px" }}>
          Langkah {snap.hours ? 2 : 1} dari 2: {snap.hours ? "Lapangan pertama dan harganya" : "Jam buka venue"}. Setelah itu kamu bisa mengatur rekening dan menerima booking.
        </p>
      )}

      {(!firstTime || !snap.hours) && <section style={card}>
        <strong style={{ color: C.text }}>Jam buka</strong>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "end", marginTop: 10 }}>
          <div><label style={ADMIN_LABEL_STYLE} htmlFor="h-open">Buka</label>
            <select id="h-open" style={ADMIN_INPUT_STYLE} value={open} onChange={(e) => setOpen(e.target.value)}>{HOURS.slice(0, -1).map((h) => <option key={h}>{h}</option>)}</select></div>
          <div><label style={ADMIN_LABEL_STYLE} htmlFor="h-close">Tutup</label>
            <select id="h-close" style={ADMIN_INPUT_STYLE} value={close} onChange={(e) => setClose(e.target.value)}>{HOURS.slice(1).map((h) => <option key={h}>{h}</option>)}</select></div>
          <button type="button" style={{ ...ADMIN_PRIMARY_BTN_STYLE, gridColumn: "1 / -1" }} disabled={busy} onClick={() => send({ action: "set_hours", open, close }, "Jam buka tersimpan.")}>{firstTime ? "Simpan dan lanjut" : "Simpan"}</button>
        </div>
      </section>}

      {!firstTime && <section style={card}>
        <strong style={{ color: C.text }}>Lapangan kamu ({snap.courts.length})</strong>
        {snap.courts.length === 0 && <p style={{ fontSize: 13, color: C.textMuted, margin: "8px 0 0" }}>Belum ada lapangan. Tambahkan yang pertama di bawah.</p>}
        {snap.courts.map((c) => (
          <div key={c.id} style={{ borderTop: `1px solid ${C.border}`, marginTop: 12, paddingTop: 12, opacity: c.active ? 1 : 0.6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ color: C.text, fontWeight: 600 }}>{c.name} <span style={{ color: C.textMuted, fontWeight: 400, fontSize: 12 }}>· {c.typeLabel}{c.active ? "" : " · nonaktif"}</span></span>
              <span style={{ fontSize: 13, color: C.textSec }}>Hari biasa {rp(c.weekday)} · Akhir pekan {rp(c.weekend)}</span>
            </div>
            {edit?.id === c.id ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
                <div><label style={ADMIN_LABEL_STYLE} htmlFor={`ew-${c.id}`}>Hari biasa</label><PriceSelect id={`ew-${c.id}`} value={edit.weekday} onChange={(v) => setEdit({ ...edit, weekday: v })} /></div>
                <div><label style={ADMIN_LABEL_STYLE} htmlFor={`ee-${c.id}`}>Akhir pekan</label><PriceSelect id={`ee-${c.id}`} value={edit.weekend} onChange={(v) => setEdit({ ...edit, weekend: v })} /></div>
                <button type="button" style={ADMIN_PRIMARY_BTN_STYLE} disabled={busy || !edit.weekday || !edit.weekend}
                  onClick={async () => { if (await send({ action: "set_price", courtId: c.id, weekday: Number(edit.weekday), weekend: Number(edit.weekend) }, "Harga tersimpan.")) setEdit(null) }}>Simpan harga</button>
                <button type="button" style={{ ...ADMIN_PRIMARY_BTN_STYLE, background: "transparent", color: C.textSec, border: `1px solid ${C.border}` }} onClick={() => setEdit(null)}>Batal</button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button type="button" style={{ ...ADMIN_PRIMARY_BTN_STYLE, background: C.elevated, color: C.text }} onClick={() => setEdit({ id: c.id, weekday: String(c.weekday || ""), weekend: String(c.weekend || "") })}>Ubah harga</button>
                <button type="button" style={{ ...ADMIN_PRIMARY_BTN_STYLE, background: "transparent", color: C.textSec, border: `1px solid ${C.border}` }} disabled={busy}
                  onClick={() => send({ action: "toggle_court", courtId: c.id, active: !c.active }, c.active ? "Lapangan dinonaktifkan." : "Lapangan diaktifkan.")}>{c.active ? "Nonaktifkan" : "Aktifkan"}</button>
              </div>
            )}
          </div>
        ))}
      </section>}

      {(!firstTime || snap.hours) && <section style={card}>
        <strong style={{ color: C.text }}>{firstTime ? "Lapangan pertama" : "Tambah lapangan"}</strong>
        <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
          <div><label style={ADMIN_LABEL_STYLE} htmlFor="c-name">Nama lapangan</label>
            <input id="c-name" style={ADMIN_INPUT_STYLE} value={name} maxLength={60} placeholder="Contoh: Lapangan 1" onChange={(e) => setName(e.target.value)} /></div>
          <div><label style={ADMIN_LABEL_STYLE} htmlFor="c-type">Jenis olahraga</label>
            <select id="c-type" style={ADMIN_INPUT_STYLE} value={type} onChange={(e) => setType(e.target.value)}>{COURT_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><label style={ADMIN_LABEL_STYLE} htmlFor="c-wd">Harga hari biasa</label><PriceSelect id="c-wd" value={weekday} onChange={setWeekday} /></div>
            <div><label style={ADMIN_LABEL_STYLE} htmlFor="c-we">Harga akhir pekan</label><PriceSelect id="c-we" value={weekend} onChange={setWeekend} /></div>
          </div>
          <button type="button" style={ADMIN_PRIMARY_BTN_STYLE} disabled={busy || name.trim().length < 2 || !weekday || !weekend}
            onClick={async () => { if (await send({ action: "add_court", name, type, weekday: Number(weekday), weekend: Number(weekend) }, "Lapangan ditambahkan.")) { setName(""); setWeekday(""); setWeekend("") } }}>
            {busy ? "Menyimpan…" : "Tambah lapangan"}
          </button>
        </div>
      </section>}

      {!firstTime && ctx.role === "owner" && <PayoutForm kind="venue" refId={ctx.venue.id} theme="admin" onSaved={() => fetch(`/api/venue/setup?venueId=${ctx.venue.id}`).then((r) => r.json()).then((d) => setSnap(d))} />}
      </div>
      </div>
    </div>
  )
}
