"use client"

import { useEffect, useState } from "react"
import { Percent, Save } from "lucide-react"
import { C } from "@/lib/design"
import {
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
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

  return (
    <div style={{ padding: 16 }}>
      <div
        style={{
          background: C.surface,
          borderRadius: 14,
          padding: 16,
          border: `1px solid ${C.border}`,
          marginBottom: 16,
        }}
      >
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
          <button
            type="button"
            disabled={saving}
            onClick={save}
            style={{ ...ADMIN_PRIMARY_BTN_STYLE, flexShrink: 0, opacity: saving ? 0.65 : 1 }}
          >
            <Save size={16} />
            <span>{saving ? "Menyimpan…" : "Simpan"}</span>
          </button>
        </div>
      </div>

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

      <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 10 }}>Konfigurasi Aktif</div>
      {loading ? (
        <AdminLoadingState label="Memuat konfigurasi biaya…" count={2} />
      ) : fees.length === 0 ? (
        <AdminEmptyState
          icon={Percent}
          title="Belum ada konfigurasi biaya"
          description="Atur persentase komisi di kolom atas lalu tekan Simpan untuk mulai berlaku."
        />
      ) : (
        fees.map((f) => (
          <div
            key={f.id}
            style={{
              background: C.surface,
              borderRadius: 14,
              padding: 14,
              border: `1px solid ${C.border}`,
              marginBottom: 8,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Percent size={15} color={C.accent} />
                <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{f.fee_pct}%</span>
              </div>
              <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                {f.venue_id ? "Khusus per venue" : "Bawaan seluruh platform"}
              </div>
            </div>
            <AdminStatusBadge status={f.is_active ? "active" : "inactive"} />
          </div>
        ))
      )}
    </div>
  )
}
