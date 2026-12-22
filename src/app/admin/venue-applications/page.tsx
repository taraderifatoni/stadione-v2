"use client"

import { useEffect, useState } from "react"

interface VenueApplication {
  id: string
  venue_name: string
  city: string
  province: string
  sports: string[] | null
  contact_phone: string
  has_booking_system: boolean
  status: string
}

async function fetchApps(): Promise<{ apps: VenueApplication[]; error: string }> {
  const r = await fetch("/api/admin/venue-applications")
  if (!r.ok) return { apps: [], error: r.status === 403 ? "Khusus platform admin" : "Gagal memuat" }
  return { apps: (await r.json()).applications || [], error: "" }
}

export default function VenueApplicationsAdmin() {
  const [apps, setApps] = useState<VenueApplication[]>([])
  const [error, setError] = useState("")
  useEffect(() => {
    let live = true
    fetchApps().then(r => { if (live) { setApps(r.apps); setError(r.error) } })
    return () => { live = false }
  }, [])
  async function decide(id: string, decision: "approved" | "rejected") {
    const r = await fetch("/api/admin/venue-applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision }) })
    const failure = r.ok ? "" : (await r.json().catch(() => ({}))).error || "Gagal"
    const next = await fetchApps()
    setApps(next.apps); setError(failure || next.error)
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
