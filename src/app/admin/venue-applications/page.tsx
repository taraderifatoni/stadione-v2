"use client"

import { useEffect, useState } from "react"
import { Check, X } from "lucide-react"
import { C } from "@/lib/design"
import { REJECT_REASONS } from "@/lib/partner/reject-reasons"
import { SegmentTabs } from "@/components/admin/SegmentTabs"
import {
  ADMIN_PRIMARY_BTN_STYLE,
  ADMIN_SECONDARY_BTN_STYLE,
  AdminColumn,
  AdminDataTable,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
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
  const [rejecting, setRejecting] = useState<VenueApplication | null>(null)
  const [rejectReason, setRejectReason] = useState("")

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

  async function decide(id: string, decision: "approved" | "rejected", reason?: string) {
    setBusyId(id)
    setError("")
    setMsg("")
    const r = await fetch("/api/admin/venue-applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, decision, reason }),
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

  const columns: AdminColumn<VenueApplication>[] = [
    {
      key: "venue",
      label: "Venue",
      render: (a) => (
        <div>
          <div style={{ fontWeight: 700 }}>{a.venue_name}</div>
          <div style={{ fontSize: 12, color: C.textMuted }}>{a.has_booking_system ? "Sudah punya sistem booking" : "Belum punya sistem booking"}</div>
        </div>
      ),
    },
    { key: "place", label: "Kota", width: 150, render: (a) => [a.city, a.province].filter(Boolean).join(", ") || "-" },
    { key: "sports", label: "Olahraga", width: 170, render: (a) => ((a.sports || []).join(", ") || "-") },
    { key: "phone", label: "WhatsApp", width: 135, render: (a) => <span style={{ whiteSpace: "nowrap" }}>{a.contact_phone || "-"}</span> },
    { key: "status", label: "Status", width: 115, render: (a) => <AdminStatusBadge status={a.status} /> },
    {
      key: "actions",
      label: "Keputusan",
      align: "right",
      width: 300,
      render: (a) => {
        if (a.status !== "pending") return <span style={{ fontSize: 13, color: C.textMuted }}>Sudah diputuskan</span>
        const isBusy = busyId === a.id
        return (
          <div style={{ display: "inline-flex", gap: 8, justifyContent: "flex-end", flexWrap: "nowrap" }}>
            <button type="button" disabled={isBusy} onClick={() => { setRejecting(a); setRejectReason("") }} style={{ ...ADMIN_SECONDARY_BTN_STYLE, color: "#FCA5A5", opacity: isBusy ? 0.65 : 1, minHeight: 40, whiteSpace: "nowrap" }}>
              <X size={15} />
              <span>Tolak</span>
            </button>
            <button type="button" disabled={isBusy} onClick={() => decide(a.id, "approved")} style={{ ...ADMIN_PRIMARY_BTN_STYLE, opacity: isBusy ? 0.65 : 1, minHeight: 40, whiteSpace: "nowrap" }}>
              <Check size={15} />
              <span>{isBusy ? "Memproses…" : "Setujui & buat venue"}</span>
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Mitra" subtitle={`${apps.filter((a) => a.status === "pending").length} pengajuan menunggu keputusan`} />
      <SegmentTabs active="pengajuan" tabs={[{ key: "pengajuan", label: "Pengajuan" }, { key: "daftar", label: "Daftar venue", href: "/admin/venues" }]} />
      {msg && (
        <div role="status" style={{ background: C.successBg, color: "#4CAF50", padding: "10px 14px", borderRadius: 10, fontSize: 13, marginBottom: 12 }}>
          {msg}
        </div>
      )}
      {error && <AdminErrorBanner message={error} />}
      {loading ? (
        <AdminLoadingState label="Memuat pengajuan pengelola venue…" count={3} />
      ) : (
        <AdminDataTable columns={columns} rows={apps} emptyText="Belum ada pengajuan venue." />
      )}
      {rejecting && (
        <div role="dialog" aria-modal="true" aria-labelledby="reject-title" onClick={() => setRejecting(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 14, padding: 20, width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 id="reject-title" style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Tolak {rejecting.venue_name}?</h2>
            <p style={{ fontSize: 13, color: C.textSec, margin: 0 }}>Pilih alasan. Pendaftar akan melihat alasan ini.</p>
            <div role="radiogroup" aria-label="Alasan penolakan" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {Object.entries(REJECT_REASONS).map(([k, t]) => (
                <label key={k} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, color: C.text, cursor: "pointer" }}>
                  <input type="radio" name="reject-reason" value={k} checked={rejectReason === k} onChange={() => setRejectReason(k)} style={{ marginTop: 3 }} />
                  <span>{t}</span>
                </label>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setRejecting(null)} style={ADMIN_SECONDARY_BTN_STYLE}>Batal</button>
              <button
                type="button"
                disabled={!rejectReason || busyId === rejecting.id}
                onClick={() => { const id = rejecting.id; setRejecting(null); decide(id, "rejected", rejectReason) }}
                style={{ ...ADMIN_PRIMARY_BTN_STYLE, opacity: !rejectReason ? 0.5 : 1 }}
              >
                Tolak pengajuan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
