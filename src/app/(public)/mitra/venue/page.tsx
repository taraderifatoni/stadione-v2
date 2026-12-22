"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"

const SPORTS = ["Futsal", "Sepak bola", "Mini soccer", "Badminton", "Basket", "Voli", "Tenis", "Padel", "Renang", "Gym / fitness", "Lainnya"]
const field: React.CSSProperties = { width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid #d0d5dd", fontSize: 16, boxSizing: "border-box" }
const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 600, margin: "14px 0 6px" }

export default function VenuePartnerPage() {
  const [user, setUser] = useState<any>(undefined)
  const [apps, setApps] = useState<any[]>([])
  const [sports, setSports] = useState<string[]>([])
  const [province, setProvince] = useState("")
  const [city, setCity] = useState("")
  const [venueName, setVenueName] = useState("")
  const [phone, setPhone] = useState("")
  const [address, setAddress] = useState("")
  const [courts, setCourts] = useState("")
  const [hasSystem, setHasSystem] = useState(false)
  const [msg, setMsg] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const code = PROVINCES.find(p => p.name === province)?.code
  const cities = code ? REGENCIES[code] || [] : []

  async function loadApps() {
    const r = await fetch("/api/venue-applications")
    if (r.ok) setApps((await r.json()).applications || [])
  }
  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => { setUser(data.user || null); if (data.user) loadApps() })
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setMsg(""); setBusy(true)
    const r = await fetch("/api/venue-applications", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venue_name: venueName, sports, province, city, contact_phone: phone, address, court_count: courts, has_booking_system: hasSystem }),
    })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setError(d.error || "Gagal mengirim pengajuan"); return }
    setMsg("Pengajuan terkirim. Tim Stadione akan menghubungi lewat WhatsApp setelah meninjau.")
    setVenueName(""); setSports([]); setAddress(""); setCourts(""); loadApps()
  }

  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "24px 16px 80px" }}>
      <h1 style={{ fontSize: 26, margin: "0 0 6px" }}>Daftarkan venue Anda</h1>
      <p style={{ color: "#555", margin: "0 0 18px" }}>Pengelola lapangan atau gym yang belum punya sistem booking: daftar gratis, tim kami meninjau lalu akun pengelola Anda aktif.</p>

      {user === undefined && <p>Memuat…</p>}
      {user === null && (
        <p><Link href="/login?redirect=/mitra/venue">Masuk</Link> atau <Link href="/register">buat akun</Link> dulu untuk mendaftarkan venue.</p>
      )}
      {user && (
        <>
          {apps.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <strong>Pengajuan Anda</strong>
              {apps.map(a => <div key={a.id} style={{ fontSize: 14, padding: "6px 0" }}>{a.venue_name} ({a.city}): {a.status === "pending" ? "menunggu tinjauan" : a.status === "approved" ? "disetujui" : "belum disetujui"}</div>)}
            </div>
          )}
          <form onSubmit={submit}>
            <label style={label} htmlFor="vn">Nama venue</label>
            <input id="vn" style={field} required minLength={2} maxLength={120} value={venueName} onChange={e => setVenueName(e.target.value)} />
            <span style={label}>Olahraga yang tersedia</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {SPORTS.map(s => (
                <label key={s} style={{ border: "1px solid #d0d5dd", borderRadius: 999, padding: "8px 14px", fontSize: 14, background: sports.includes(s) ? "#111" : "#fff", color: sports.includes(s) ? "#fff" : "#111" }}>
                  <input type="checkbox" hidden checked={sports.includes(s)} onChange={() => setSports(sports.includes(s) ? sports.filter(x => x !== s) : [...sports, s])} />{s}
                </label>
              ))}
            </div>
            <label style={label} htmlFor="pv">Provinsi</label>
            <select id="pv" style={field} required value={province} onChange={e => { setProvince(e.target.value); setCity("") }}>
              <option value="">Pilih provinsi</option>
              {PROVINCES.map(p => <option key={p.code}>{p.name}</option>)}
            </select>
            <label style={label} htmlFor="ct">Kota / kabupaten</label>
            <select id="ct" style={field} required value={city} onChange={e => setCity(e.target.value)} disabled={!cities.length}>
              <option value="">Pilih kota</option>
              {cities.map(c => <option key={c}>{c}</option>)}
            </select>
            <label style={label} htmlFor="ph">Nomor WhatsApp pengelola</label>
            <input id="ph" style={field} required inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" />
            <label style={label} htmlFor="cc">Jumlah lapangan (opsional)</label>
            <select id="cc" style={field} value={courts} onChange={e => setCourts(e.target.value)}>
              <option value="">Tidak tahu / lewati</option>
              {[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <label style={{ ...label, display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={hasSystem} onChange={e => setHasSystem(e.target.checked)} /> Saya sudah punya sistem booking lain
            </label>
            <label style={label} htmlFor="ad">Alamat (opsional)</label>
            <textarea id="ad" style={field} maxLength={300} rows={2} value={address} onChange={e => setAddress(e.target.value)} />
            {error && <p role="alert" style={{ color: "#b42318" }}>{error}</p>}
            {msg && <p role="status" style={{ color: "#067647" }}>{msg}</p>}
            <button type="submit" disabled={busy || !sports.length} style={{ marginTop: 18, width: "100%", padding: 14, borderRadius: 12, background: "#111", color: "#fff", border: 0, fontSize: 16, fontWeight: 700 }}>{busy ? "Mengirim…" : "Kirim pengajuan"}</button>
          </form>
        </>
      )}
    </main>
  )
}
