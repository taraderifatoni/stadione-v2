"use client"

import { useEffect, useState } from "react"
import { Plus, Ticket } from "lucide-react"
import { C } from "@/lib/design"
import { formatDateId } from "@/components/admin/admin-helpers"
import {
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  ADMIN_SECONDARY_BTN_STYLE,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

interface DiscountRow {
  id: string
  code: string
  discount_value: number
  valid_until?: string | null
  current_usage?: number | null
  max_total_usage?: number | null
}

async function fetchDiscounts(): Promise<{ items: DiscountRow[]; error: string }> {
  try {
    const r = await fetch("/api/admin/discounts")
    const data = await r.json().catch(() => ({}))
    if (!r.ok) {
      return { items: [], error: (data as { error?: string }).error || "Gagal memuat daftar diskon." }
    }
    return { items: Array.isArray(data) ? (data as DiscountRow[]) : [], error: "" }
  } catch {
    return { items: [], error: "Gagal terhubung ke server." }
  }
}

export default function AdminDiscounts() {
  const [discounts, setDiscounts] = useState<DiscountRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [code, setCode] = useState("")
  const [discValue, setDiscValue] = useState("")
  const [days, setDays] = useState("30")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    let live = true
    fetchDiscounts().then((res) => {
      if (!live) return
      setDiscounts(res.items)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [])

  async function create() {
    const cleanCode = code.trim().toUpperCase()
    const parsedDisc = Number(discValue)
    const parsedDays = Number.parseInt(days, 10)
    if (!cleanCode) {
      setError("Kode promo wajib diisi.")
      return
    }
    if (!Number.isFinite(parsedDisc) || parsedDisc <= 0 || parsedDisc > 100) {
      setError("Persentase diskon harus antara 1 sampai 100.")
      return
    }
    if (!Number.isFinite(parsedDays) || parsedDays < 1) {
      setError("Masa berlaku minimal 1 hari.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const until = new Date()
      until.setDate(until.getDate() + parsedDays)
      const res = await fetch("/api/admin/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cleanCode,
          discount_value: parsedDisc,
          valid_until: until.toISOString(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError((data as { error?: string }).error || "Gagal menyimpan kode promo.")
        return
      }
      const next = await fetchDiscounts()
      setDiscounts(next.items)
      setError(next.error)
      setShowForm(false)
      setCode("")
      setDiscValue("")
      setDays("30")
      setMsg("Kode promo berhasil disimpan.")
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
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>Daftar Kode Promo</span>
        {!showForm && (
          <button
            type="button"
            onClick={() => {
              setError("")
              setShowForm(true)
            }}
            style={ADMIN_PRIMARY_BTN_STYLE}
          >
            <Plus size={16} />
            Tambah diskon
          </button>
        )}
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

      {showForm && (
        <div
          style={{
            background: C.surface,
            borderRadius: 14,
            padding: 16,
            border: `1px solid ${C.border}`,
            marginBottom: 16,
          }}
        >
          <div style={{ marginBottom: 12 }}>
            <label htmlFor="discount-code" style={ADMIN_LABEL_STYLE}>
              Kode promo
            </label>
            <input
              id="discount-code"
              type="text"
              placeholder="Contoh: MAINBARENG20"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              style={ADMIN_INPUT_STYLE}
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginBottom: 14 }}>
            <div>
              <label htmlFor="discount-value" style={ADMIN_LABEL_STYLE}>
                Diskon (%)
              </label>
              <input
                id="discount-value"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                placeholder="10"
                value={discValue}
                onChange={(e) => setDiscValue(e.target.value)}
                style={ADMIN_INPUT_STYLE}
              />
            </div>
            <div>
              <label htmlFor="discount-days" style={ADMIN_LABEL_STYLE}>
                Masa berlaku (hari)
              </label>
              <input
                id="discount-days"
                type="number"
                inputMode="numeric"
                min={1}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                style={ADMIN_INPUT_STYLE}
              />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              style={{ ...ADMIN_SECONDARY_BTN_STYLE, flex: 1 }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={create}
              style={{ ...ADMIN_PRIMARY_BTN_STYLE, flex: 1, opacity: saving ? 0.65 : 1 }}
            >
              {saving ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <AdminLoadingState label="Memuat daftar diskon…" count={3} />
      ) : discounts.length === 0 ? (
        <AdminEmptyState
          icon={Ticket}
          title="Belum ada kode promo"
          description="Buat kode promo untuk menarik lebih banyak pemain melakukan booking."
          actionLabel="Tambah diskon"
          onAction={() => setShowForm(true)}
        />
      ) : (
        discounts.map((d) => (
          <div
            key={d.id}
            style={{
              background: C.surface,
              borderRadius: 14,
              padding: 16,
              border: `1px solid ${C.border}`,
              marginBottom: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <Ticket size={16} color={C.primaryLight} style={{ flexShrink: 0 }} />
                <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{d.code}</span>
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: C.accent, flexShrink: 0 }}>
                {d.discount_value}%
              </span>
            </div>
            <div style={{ fontSize: 12, color: C.textMuted }}>
              Berlaku sampai {formatDateId(d.valid_until)} · {d.current_usage || 0}/{d.max_total_usage || "tanpa batas"} terpakai
            </div>
          </div>
        ))
      )}
    </div>
  )
}
