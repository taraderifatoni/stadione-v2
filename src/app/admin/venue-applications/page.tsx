"use client"

import { useEffect, useState } from "react"
import { Check, ClipboardCheck, Phone, X } from "lucide-react"
import { C } from "@/lib/design"
import {
  ADMIN_PRIMARY_BTN_STYLE,
  ADMIN_SECONDARY_BTN_STYLE,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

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
  if (!r.ok) return { apps: [], error: r.status === 403 ? "Khusus admin platform." : "Gagal memuat pengajuan." }
  return { apps: (await r.json()).applications || [], error: "" }
}

export default function VenueApplicationsAdmin() {
  const [apps, setApps] = useState<VenueApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [msg, setMsg] = useState("")

  useEffect(() => {
    let live = true
    fetchApps()
      .then((r) => {
        if (live) {
          setApps(r.apps)
          setError(r.error)
        }
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [])

  async function decide(id: string, decision: "approved" | "rejected") {
    setBusyId(id)
    setError("")
    setMsg("")
    const r = await fetch("/api/admin/venue-applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, decision }),
    })
    const failure = r.ok ? "" : (await r.json().catch(() => ({}))).error || "Gagal menyimpan keputusan."
    const next = await fetchApps()
    setApps(next.apps)
    setError(failure || next.error)
    if (!failure && !next.error) {
      setMsg(decision === "approved" ? "Pengajuan disetujui dan venue berhasil dibuat." : "Pengajuan telah ditolak.")
    }
    setBusyId(null)
  }

  return (
    <div style={{ padding: 16 }}>
      {msg && (
        <div
          role="status"
          style={{
            background: C.successBg,
            color: "#4CAF50",
            padding: "10px 14px",
            borderRadius: 10,
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          {msg}
        </div>
      )}
      {error && <AdminErrorBanner message={error} />}

      {loading ? (
        <AdminLoadingState label="Memuat pengajuan pengelola venue…" count={3} />
      ) : apps.length === 0 ? (
        <AdminEmptyState
          icon={ClipboardCheck}
          title="Belum ada pengajuan venue"
          description="Permintaan pendaftaran venue baru dari calon mitra pengelola akan muncul di halaman ini."
          actionLabel="Lihat venue aktif"
          actionHref="/admin/venues"
        />
      ) : (
        apps.map((a) => {
          const isBusy = busyId === a.id
          return (
            <div
              key={a.id}
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 14,
                padding: 16,
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 10,
                  marginBottom: 6,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{a.venue_name}</div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                    {a.city}, {a.province}
                  </div>
                </div>
                <AdminStatusBadge status={a.status} />
              </div>

              <div style={{ fontSize: 13, color: C.textSec, marginTop: 8, lineHeight: 1.5 }}>
                {(a.sports || []).length > 0 && <div>Olahraga: {(a.sports || []).join(", ")}</div>}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                  <Phone size={13} color={C.textMuted} />
                  <span>WA: {a.contact_phone || "-"}</span>
                </div>
                {a.has_booking_system && (
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>
                    Sudah memakai sistem booking sebelumnya
                  </div>
                )}
              </div>

              {a.status === "pending" && (
                <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => decide(a.id, "approved")}
                    style={{
                      ...ADMIN_PRIMARY_BTN_STYLE,
                      flex: "1 1 160px",
                      opacity: isBusy ? 0.65 : 1,
                    }}
                  >
                    <Check size={16} />
                    <span>{isBusy ? "Memproses…" : "Setujui & buat venue"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => decide(a.id, "rejected")}
                    style={{
                      ...ADMIN_SECONDARY_BTN_STYLE,
                      flex: "0 1 110px",
                      color: "#FCA5A5",
                      opacity: isBusy ? 0.65 : 1,
                    }}
                  >
                    <X size={16} />
                    <span>Tolak</span>
                  </button>
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
