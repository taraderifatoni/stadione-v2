"use client"

import { useEffect, useState } from "react"
import { Save } from "lucide-react"
import { C } from "@/lib/design"
import {
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  AdminColumn,
  AdminDataTable,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

interface FeeRow {
  id: string
  fee_pct: number
  venue_id?: string | null
  is_active?: boolean | null
}

async function fetchFees(): Promise<{ items: FeeRow[]; error: string }> {
  try {
    const r = await fetch("/api/admin/fees")
    const data = await r.json().catch(() => ({}))
    if (!r.ok) {
      return { items: [], error: (data as { error?: string }).error || "Gagal memuat konfigurasi biaya platform." }
    }
    return { items: Array.isArray(data) ? (data as FeeRow[]) : [], error: "" }
  } catch {
    return { items: [], error: "Gagal terhubung ke server." }
  }
}

function useVenueNames(): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    fetch("/api/admin/platform-data?kind=venues")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Array<{ id: string; name?: string | null }>) => {
        if (!Array.isArray(list)) return
        setNames(Object.fromEntries(list.map((v) => [v.id, v.name || "Venue"])))
      })
      .catch(() => setNames({}))
  }, [])
  return names
}

export default function AdminFees() {
  const [pct, setPct] = useState("5")
  const [fees, setFees] = useState<FeeRow[]>([])
  const [msg, setMsg] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    fetchFees().then((res) => {
      if (!live) return
      setFees(res.items)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [])

  async function save() {
    const parsed = Number(pct)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      setError("Persentase komisi harus antara 0 sampai 100.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const res = await fetch("/api/admin/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fee_pct: parsed, is_active: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError((data as { error?: string }).error || "Gagal menyimpan biaya platform.")
        return
      }
      const next = await fetchFees()
      setFees(next.items)
      setError(next.error)
      setMsg("Komisi platform disimpan.")
      setTimeout(() => setMsg(""), 3000)
    } catch {
      setError("Gagal terhubung ke server.")
    } finally {
      setSaving(false)
    }
  }

  const venueNames = useVenueNames()
  const columns: AdminColumn<FeeRow>[] = [
    { key: "pct", label: "Komisi", width: 140, render: (f) => <span style={{ fontFamily: `"Barlow Condensed", "Barlow", sans-serif`, fontWeight: 800, fontSize: 20 }}>{Number(f.fee_pct).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%</span> },
    { key: "scope", label: "Berlaku untuk", render: (f) => (f.venue_id ? venueNames[f.venue_id] || "Venue tertentu" : "Seluruh platform") },
    { key: "status", label: "Status", width: 140, render: (f) => <AdminStatusBadge status={f.is_active ? "active" : "inactive"} /> },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader title="Biaya Platform" subtitle="Komisi per transaksi yang dipotong dari setiap booking" />
      <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div>
          <div style={{ background: C.surface, borderRadius: 14, padding: 16, border: `1px solid ${C.border}` }}>
            <label htmlFor="platform-fee-pct" style={ADMIN_LABEL_STYLE}>
              Komisi per transaksi (%)
            </label>
            <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
              <input
                id="platform-fee-pct"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.1"
                value={pct}
                onChange={(e) => setPct(e.target.value)}
                style={{ ...ADMIN_INPUT_STYLE, flex: 1 }}
              />
              <button type="button" disabled={saving} onClick={save} style={{ ...ADMIN_PRIMARY_BTN_STYLE, flexShrink: 0, opacity: saving ? 0.65 : 1 }}>
                <Save size={16} />
                <span>{saving ? "Menyimpan…" : "Simpan"}</span>
              </button>
            </div>
          </div>
          {msg && (
            <div role="status" style={{ background: C.successBg, color: "#4CAF50", padding: "10px 14px", borderRadius: 10, fontSize: 13, marginTop: 12 }}>
              {msg}
            </div>
          )}
          {error && <div style={{ marginTop: 12 }}><AdminErrorBanner message={error} /></div>}
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.textMuted, marginBottom: 10 }}>Konfigurasi aktif</div>
          {loading ? (
            <AdminLoadingState label="Memuat konfigurasi biaya…" count={2} />
          ) : (
            <AdminDataTable columns={columns} rows={fees} emptyText="Belum ada konfigurasi. Atur komisi di kiri lalu tekan Simpan." />
          )}
        </div>
      </div>
    </div>
  )
}
