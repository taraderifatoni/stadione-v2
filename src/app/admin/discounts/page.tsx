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
  AdminColumn,
  AdminDataTable,
  AdminErrorBanner,
  AdminLoadingState,
  AdminPageHeader,
} from "@/components/admin/AdminUI"

interface DiscountRow {
  id: string
  code: string
  discount_value: number
  valid_until?: string | null
  current_usage?: number | null
  max_total_usage?: number | null
  platform_share_pct?: number | null
}

/** Siapa yang menanggung potongan: data platform_discounts.platform_share_pct (100 = platform, 0 = mitra). */
function bearerLabel(share: number | null | undefined) {
  if (share === null || share === undefined || Number(share) >= 100) return "Platform"
  if (Number(share) <= 0) return "Mitra"
  return `Patungan (platform ${Number(share)}%)`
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

  const columns: AdminColumn<DiscountRow>[] = [
    { key: "code", label: "Kode", render: (d) => <span style={{ fontWeight: 700, letterSpacing: "0.04em" }}>{d.code}</span> },
    { key: "value", label: "Diskon", align: "right", width: 110, render: (d) => <span style={{ fontFamily: `"Barlow Condensed", "Barlow", sans-serif`, fontWeight: 800, fontSize: 20, color: C.accent }}>{d.discount_value}%</span> },
    { key: "bearer", label: "Ditanggung", width: 190, render: (d) => bearerLabel(d.platform_share_pct) },
    { key: "until", label: "Berlaku s/d", width: 170, render: (d) => formatDateId(d.valid_until) },
    { key: "usage", label: "Terpakai", align: "right", width: 170, render: (d) => `${d.current_usage || 0} / ${d.max_total_usage || "tanpa batas"}` },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader
        title="Promo platform"
        subtitle={`${discounts.length} kode promo`}
        actions={
          !showForm ? (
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
          ) : undefined
        }
      />

      {msg && (
        <div role="status" style={{ background: C.successBg, color: "#4CAF50", padding: "10px 14px", borderRadius: 10, fontSize: 13, marginBottom: 12 }}>
          {msg}
        </div>
      )}
      {error && <AdminErrorBanner message={error} />}

      {showForm && (
        <div style={{ background: C.surface, borderRadius: 14, padding: 18, border: `1px solid ${C.border}`, marginBottom: 16, maxWidth: 720 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 160px 200px", gap: 12, marginBottom: 14, alignItems: "end" }}>
            <div>
              <label htmlFor="discount-code" style={ADMIN_LABEL_STYLE}>
                Kode promo
              </label>
              <input id="discount-code" type="text" placeholder="Contoh: MAINBARENG20" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} style={ADMIN_INPUT_STYLE} />
            </div>
            <div>
              <label htmlFor="discount-value" style={ADMIN_LABEL_STYLE}>
                Diskon (%)
              </label>
              <input id="discount-value" type="number" inputMode="numeric" min={1} max={100} placeholder="10" value={discValue} onChange={(e) => setDiscValue(e.target.value)} style={ADMIN_INPUT_STYLE} />
            </div>
            <div>
              <label htmlFor="discount-days" style={ADMIN_LABEL_STYLE}>
                Masa berlaku (hari)
              </label>
              <input id="discount-days" type="number" inputMode="numeric" min={1} value={days} onChange={(e) => setDays(e.target.value)} style={ADMIN_INPUT_STYLE} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setShowForm(false)} style={ADMIN_SECONDARY_BTN_STYLE}>
              Batal
            </button>
            <button type="button" disabled={saving} onClick={create} style={{ ...ADMIN_PRIMARY_BTN_STYLE, opacity: saving ? 0.65 : 1 }}>
              {saving ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <AdminLoadingState label="Memuat daftar diskon…" count={3} />
      ) : (
        <AdminDataTable columns={columns} rows={discounts} emptyText="Belum ada kode promo." />
      )}
      {!loading && discounts.length === 0 && !showForm && (
        <div style={{ marginTop: 12 }}>
          <button type="button" onClick={() => setShowForm(true)} style={{ ...ADMIN_SECONDARY_BTN_STYLE, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Ticket size={15} aria-hidden /> Buat kode pertama
          </button>
        </div>
      )}
    </div>
  )
}
