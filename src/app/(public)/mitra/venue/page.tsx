"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"
import { REJECT_REASONS } from "@/lib/partner/checklist"
import "../../home.css"
import "./mitra.css"

const SPORTS = ["Futsal", "Sepak bola", "Mini soccer", "Badminton", "Basket", "Voli", "Tenis", "Padel", "Renang", "Gym / fitness", "Lainnya"]
export default function VenuePartnerPage() {
  const [user, setUser] = useState<{ id: string } | null | undefined>(undefined)
  const [apps, setApps] = useState<{ id: string; venue_name: string; city: string; status: string; decision_note?: string | null; venue_slug?: string | null }[]>([])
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
    <div className="bk-home">
      <section className="bk-hero" aria-labelledby="mt-h1">
        <div className="bk-wrap">
          <p className="bk-kicker">Mitra / Pengelola venue</p>
          <h1 id="mt-h1" className="bk-h1">Buka<br />lapanganmu<span aria-hidden="true">.</span></h1>
          <p className="bk-sub">Belum punya sistem booking? Daftar gratis, tim kami meninjau lalu akun pengelola aktif.</p>
        </div>
      </section>
      <div className="bk-wrap" style={{ paddingBottom: 56 }}>
        <div className="mt-layout">
        <div className="mt-form">
          {user === undefined && <p>Memuat…</p>}
          {user === null && (
            <p className="mt-lead"><Link className="mt-link" href="/login?redirect=/mitra/venue">Masuk</Link> atau <Link className="mt-link" href="/register">buat akun</Link> dulu untuk mendaftarkan venue.</p>
          )}
          {user && (
            <>
              {apps.map(a => (
                <div key={a.id} className="mt-apps" role="status">
                  <strong>{a.venue_name} ({a.city})</strong>
                  <ol style={{ listStyle: "none", display: "flex", gap: 6, padding: 0, margin: "8px 0", fontSize: 12 }}>
                    <li>✓ Terkirim</li>
                    <li>{a.status === "pending" ? "● Sedang ditinjau" : "✓ Ditinjau"}</li>
                    <li>{a.status === "approved" ? "✓ Disetujui" : a.status === "rejected" ? "✕ Belum disetujui" : "○ Hasil"}</li>
                  </ol>
                  {a.status === "pending" && <p>Tim Stadione sedang meninjau data venue kamu. Hasilnya kami kabari lewat WhatsApp dan notifikasi di akun ini.</p>}
                  {a.status === "approved" && (
                    <>
                      <p>Venue kamu sudah terdaftar di Stadione. Pemain baru bisa memesan setelah kamu menambah jam buka, lapangan, dan harga. Hanya butuh beberapa menit.</p>
                      <a className="mt-submit" style={{ display: "block", marginTop: 12, padding: "14px 18px", textAlign: "center", textDecoration: "none" }} href={a.venue_slug ? `/admin/w/${a.venue_slug}/courts` : "/profile"}>Atur lapangan dan harga</a>
                    </>
                  )}
                  {a.status === "rejected" && <p>{(a.decision_note && REJECT_REASONS[a.decision_note]) || "Pendaftaran belum bisa kami setujui. Kamu bisa mengirim ulang dengan data yang diperbarui."} Kamu bisa mendaftar ulang di bawah.</p>}
                </div>
              ))}
              {apps.some(a => a.status !== "rejected") && <p className="mt-lead" style={{ marginTop: 18 }}>Punya venue lain? Daftarkan di bawah.</p>}
              <form onSubmit={submit}>
                <div className="mt-field">
                  <label htmlFor="vn">Nama venue</label>
                  <input id="vn" className="mt-input" required minLength={2} maxLength={120} value={venueName} onChange={e => setVenueName(e.target.value)} />
                </div>
                <div className="mt-field">
                  <span>Olahraga yang tersedia</span>
                  <div className="mt-chips">
                    {SPORTS.map(s => (
                      <label key={s} data-on={sports.includes(s)}>
                        <input type="checkbox" checked={sports.includes(s)} onChange={() => setSports(sports.includes(s) ? sports.filter(x => x !== s) : [...sports, s])} />{s}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="mt-grid2">
                  <div className="mt-field">
                    <label htmlFor="pv">Provinsi</label>
                    <select id="pv" className="mt-input" required value={province} onChange={e => { setProvince(e.target.value); setCity("") }}>
                      <option value="">Pilih provinsi</option>
                      {PROVINCES.map(p => <option key={p.code}>{p.name}</option>)}
                    </select>
                  </div>
                  <div className="mt-field">
                    <label htmlFor="ct">Kota / kabupaten</label>
                    <select id="ct" className="mt-input" required value={city} onChange={e => setCity(e.target.value)} disabled={!cities.length}>
                      <option value="">Pilih kota</option>
                      {cities.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div className="mt-grid2">
                  <div className="mt-field">
                    <label htmlFor="ph">Nomor WhatsApp pengelola</label>
                    <input id="ph" className="mt-input" required inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" />
                  </div>
                  <div className="mt-field">
                    <label htmlFor="cc">Jumlah lapangan (opsional)</label>
                    <select id="cc" className="mt-input" value={courts} onChange={e => setCourts(e.target.value)}>
                      <option value="">Tidak tahu / lewati</option>
                      {[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                </div>
                <label className="mt-check">
                  <input type="checkbox" checked={hasSystem} onChange={e => setHasSystem(e.target.checked)} /> Saya sudah punya sistem booking lain
                </label>
                <div className="mt-field">
                  <label htmlFor="ad">Alamat (opsional)</label>
                  <textarea id="ad" className="mt-input" maxLength={300} rows={2} value={address} onChange={e => setAddress(e.target.value)} />
                </div>
                {error && <p role="alert" className="mt-err">{error}</p>}
                {msg && <p role="status" className="mt-ok">{msg}</p>}
                <button type="submit" className="mt-submit" disabled={busy || !sports.length}>{busy ? "Mengirim…" : "Kirim pengajuan"}</button>
              </form>
            </>
          )}
        </div>
        <aside className="mt-aside" aria-labelledby="mt-next">
          <h2 id="mt-next" className="bk-h3">Setelah kamu daftar</h2>
          <ol className="mt-steps">
            <li><b>01</b><span>Tim Stadione meninjau data venue kamu dan menghubungi lewat WhatsApp.</span></li>
            <li><b>02</b><span>Setelah disetujui, venue tampil di Stadione dan akunmu menjadi pengelola.</span></li>
            <li><b>03</b><span>Atur lapangan, jam, dan harga di dashboard pengelola. Pemain bayar online lewat QRIS, e-wallet, atau transfer bank.</span></li>
          </ol>
        </aside>
        </div>
      </div>
    </div>
  )
}
