"use client"

import { useEffect, useState } from "react"

export default function VenueApplicationsAdmin() {
  const [apps, setApps] = useState<any[]>([])
  const [error, setError] = useState("")
  async function load() {
    const r = await fetch("/api/admin/venue-applications")
    if (!r.ok) { setError(r.status === 403 ? "Khusus platform admin" : "Gagal memuat"); return }
    setApps((await r.json()).applications || [])
  }
  useEffect(() => { load() }, [])
  async function decide(id: string, decision: "approved" | "rejected") {
    setError("")
    const r = await fetch("/api/admin/venue-applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision }) })
    if (!r.ok) setError((await r.json().catch(() => ({}))).error || "Gagal")
    load()
  }
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 16, color: "#fff" }}>
      <h1>Pengajuan pengelola venue</h1>
      {error && <p role="alert" style={{ color: "#f97066" }}>{error}</p>}
      {apps.map(a => (
        <div key={a.id} style={{ border: "1px solid #444", borderRadius: 12, padding: 12, margin: "10px 0" }}>
          <strong>{a.venue_name}</strong> · {a.city}, {a.province} · {a.status}
          <div style={{ fontSize: 13, opacity: 0.8 }}>{(a.sports || []).join(", ")} · WA {a.contact_phone}{a.has_booking_system ? " · sudah punya sistem booking" : ""}</div>
          {a.status === "pending" && (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button onClick={() => decide(a.id, "approved")}>Setujui (buat venue + owner)</button>
              <button onClick={() => decide(a.id, "rejected")}>Tolak</button>
            </div>
          )}
        </div>
      ))}
      {!apps.length && !error && <p>Belum ada pengajuan.</p>}
    </main>
  )
}
