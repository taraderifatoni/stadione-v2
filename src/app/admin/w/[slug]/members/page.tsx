"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Crown, Edit3, Package, Plus, Trash2, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import {
  MEMBERSHIP_TIER_OPTIONS,
  formatBenefitsForInput,
  formatDateId,
  formatRupiah,
  parseBenefitsInput,
} from "@/components/admin/admin-helpers"
import {
  ADMIN_ICON_BTN_STYLE,
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  ADMIN_SECONDARY_BTN_STYLE,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
  AdminStatusBadge,
} from "@/components/admin/AdminUI"

interface VenueRef {
  id: string
  name: string
}

interface MemberRow {
  id: string
  end_date?: string | null
  status?: string | null
  plans?: { name?: string | null; tier_level?: number | null } | null
}

interface PlanRow {
  id: string
  name: string
  tier_level?: number | null
  price: number
  billing_cycle?: string | null
  benefits?: unknown
  is_active?: boolean | null
}

interface VisitPackageRow {
  id: string
  name: string
  visit_count: number
  price: number
  validity_days: number
  is_active?: boolean | null
}

interface MemberFormState {
  name: string
  tier_level: number
  price: string
  billing_cycle: string
  benefits: string
  visit_count: string
  validity_days: string
  is_active: boolean
}

const EMPTY_FORM: MemberFormState = {
  name: "",
  tier_level: 1,
  price: "",
  billing_cycle: "monthly",
  benefits: "",
  visit_count: "10",
  validity_days: "90",
  is_active: true,
}

export default function WorkspaceMembers() {
  const { slug } = useParams<{ slug: string }>()
  const [venue, setVenue] = useState<VenueRef | null>(null)
  const [members, setMembers] = useState<MemberRow[]>([])
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [packages, setPackages] = useState<VisitPackageRow[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<"members" | "plans" | "packages">("members")
  const [showForm, setShowForm] = useState<"plan" | "package" | null>(null)
  const [editItem, setEditItem] = useState<PlanRow | VisitPackageRow | null>(null)
  const [form, setForm] = useState<MemberFormState>(EMPTY_FORM)
  const [formErr, setFormErr] = useState("")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")

  const loadData = useCallback(async (vid: string) => {
    const supabase = createClient()
    const [m, pl, pk] = await Promise.all([
      supabase
        .from("members")
        .select("*, plans:plan_id(name, tier_level)")
        .eq("venue_id", vid)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("membership_plans").select("*").eq("venue_id", vid).order("tier_level"),
      supabase.from("visit_packages").select("*").eq("venue_id", vid).order("visit_count"),
    ])
    setMembers(Array.isArray(m.data) ? (m.data as MemberRow[]) : [])
    setPlans(Array.isArray(pl.data) ? (pl.data as PlanRow[]) : [])
    setPackages(Array.isArray(pk.data) ? (pk.data as VisitPackageRow[]) : [])
    setLoading(false)
  }, [])

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("venues")
      .select("id, name")
      .eq("slug", slug)
      .single()
      .then(({ data: v }) => {
        if (!v) {
          setLoading(false)
          return
        }
        const venueRef = v as VenueRef
        setVenue(venueRef)
        void loadData(venueRef.id)
      })
  }, [slug, loadData])

  function openForm(type: "plan" | "package", item?: PlanRow | VisitPackageRow) {
    setFormErr("")
    setEditItem(item || null)
    if (type === "plan") {
      const plan = item as PlanRow | undefined
      setForm(
        plan
          ? {
              ...EMPTY_FORM,
              name: plan.name || "",
              tier_level: Number(plan.tier_level || 1),
              price: String(plan.price ?? ""),
              billing_cycle: plan.billing_cycle || "monthly",
              benefits: formatBenefitsForInput(plan.benefits),
              is_active: plan.is_active ?? true,
            }
          : EMPTY_FORM
      )
    } else {
      const pkg = item as VisitPackageRow | undefined
      setForm(
        pkg
          ? {
              ...EMPTY_FORM,
              name: pkg.name || "",
              visit_count: String(pkg.visit_count ?? 1),
              price: String(pkg.price ?? ""),
              validity_days: String(pkg.validity_days ?? 90),
              is_active: pkg.is_active ?? true,
            }
          : EMPTY_FORM
      )
    }
    setShowForm(type)
  }

  async function savePlan() {
    if (!venue) return
    if (!form.name.trim()) {
      setFormErr("Nama paket wajib diisi.")
      return
    }
    const price = Number(form.price)
    if (!Number.isFinite(price) || price < 0) {
      setFormErr("Harga paket harus berupa angka valid.")
      return
    }
    setSaving(true)
    setFormErr("")
    const supabase = createClient()
    const data = {
      name: form.name.trim(),
      venue_id: venue.id,
      price,
      tier_level: Number(form.tier_level) || 1,
      billing_cycle: form.billing_cycle || "monthly",
      benefits: parseBenefitsInput(form.benefits),
      is_active: form.is_active,
    }
    const result = editItem
      ? await supabase.from("membership_plans").update(data).eq("id", editItem.id)
      : await supabase.from("membership_plans").insert(data)
    setSaving(false)
    if (result.error) {
      setFormErr(result.error.message || "Gagal menyimpan paket.")
      return
    }
    setShowForm(null)
    setMsg("Paket membership disimpan.")
    await loadData(venue.id)
    setTimeout(() => setMsg(""), 2500)
  }

  async function savePackage() {
    if (!venue) return
    if (!form.name.trim()) {
      setFormErr("Nama paket kunjungan wajib diisi.")
      return
    }
    const price = Number(form.price)
    const visitCount = Number(form.visit_count)
    const validityDays = Number(form.validity_days)
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(visitCount) || visitCount < 1) {
      setFormErr("Periksa kembali jumlah kunjungan dan harga paket.")
      return
    }
    setSaving(true)
    setFormErr("")
    const supabase = createClient()
    const data = {
      name: form.name.trim(),
      venue_id: venue.id,
      price,
      visit_count: visitCount,
      validity_days: Number.isFinite(validityDays) && validityDays > 0 ? validityDays : 90,
      is_active: form.is_active,
    }
    const result = editItem
      ? await supabase.from("visit_packages").update(data).eq("id", editItem.id)
      : await supabase.from("visit_packages").insert(data)
    setSaving(false)
    if (result.error) {
      setFormErr(result.error.message || "Gagal menyimpan paket kunjungan.")
      return
    }
    setShowForm(null)
    setMsg("Paket kunjungan disimpan.")
    await loadData(venue.id)
    setTimeout(() => setMsg(""), 2500)
  }

  async function deleteItem(type: "plan" | "package", item: PlanRow | VisitPackageRow) {
    if (!venue) return
    const label = type === "plan" ? "paket membership" : "paket kunjungan"
    if (!window.confirm(`Hapus ${label} "${item.name}"? Tindakan ini tidak bisa dibatalkan.`)) return
    const supabase = createClient()
    await supabase.from(type === "plan" ? "membership_plans" : "visit_packages").delete().eq("id", item.id)
    setMsg("Paket berhasil dihapus.")
    await loadData(venue.id)
    setTimeout(() => setMsg(""), 2500)
  }

  const tabStyle = (active: boolean) => ({
    flex: 1,
    minHeight: 44,
    padding: "8px 6px",
    borderRadius: 8,
    border: "none",
    background: active ? C.primary : "transparent",
    color: active ? "#FFFFFF" : C.textMuted,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  })

  return (
    <div style={{ padding: 16 }}>
      <div
        role="tablist"
        aria-label="Kategori membership"
        style={{ display: "flex", gap: 4, marginBottom: 16, background: C.surface, borderRadius: 12, padding: 4, border: `1px solid ${C.border}` }}
      >
        <button type="button" role="tab" aria-selected={tab === "members"} onClick={() => setTab("members")} style={tabStyle(tab === "members")}>
          <Users size={14} />
          <span>Member</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "plans"} onClick={() => setTab("plans")} style={tabStyle(tab === "plans")}>
          <Crown size={14} />
          <span>Paket</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "packages"} onClick={() => setTab("packages")} style={tabStyle(tab === "packages")}>
          <Package size={14} />
          <span>Kunjungan</span>
        </button>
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
            textAlign: "center",
            marginBottom: 12,
          }}
        >
          {msg}
        </div>
      )}

      {showForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editItem ? "Ubah paket" : "Tambah paket"}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 16,
          }}
        >
          <div
            style={{
              background: C.surface,
              borderRadius: 16,
              padding: 20,
              maxWidth: 420,
              width: "100%",
              maxHeight: "86vh",
              overflowY: "auto",
              border: `1px solid ${C.border}`,
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, color: C.text, marginBottom: 14 }}>
              {editItem ? "Ubah" : "Tambah"} {showForm === "plan" ? "Paket Membership" : "Paket Kunjungan"}
            </div>
            {formErr && <AdminErrorBanner message={formErr} />}

            <div style={{ marginBottom: 12 }}>
              <label htmlFor="member-form-name" style={ADMIN_LABEL_STYLE}>
                Nama paket
              </label>
              <input
                id="member-form-name"
                type="text"
                placeholder={showForm === "plan" ? "Contoh: Gold Bulanan" : "Contoh: Paket 10x Main"}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={ADMIN_INPUT_STYLE}
              />
            </div>

            {showForm === "plan" ? (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="member-form-tier" style={ADMIN_LABEL_STYLE}>
                    Tingkat paket
                  </label>
                  <select
                    id="member-form-tier"
                    value={form.tier_level}
                    onChange={(e) => setForm({ ...form, tier_level: Number(e.target.value) })}
                    style={ADMIN_INPUT_STYLE}
                  >
                    {MEMBERSHIP_TIER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="member-form-billing" style={ADMIN_LABEL_STYLE}>
                    Periode tagihan
                  </label>
                  <select
                    id="member-form-billing"
                    value={form.billing_cycle}
                    onChange={(e) => setForm({ ...form, billing_cycle: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  >
                    <option value="monthly">Bulanan</option>
                    <option value="quarterly">3 Bulan</option>
                    <option value="yearly">Tahunan</option>
                  </select>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="member-form-benefits" style={ADMIN_LABEL_STYLE}>
                    Keuntungan paket (satu per baris)
                  </label>
                  <textarea
                    id="member-form-benefits"
                    rows={3}
                    placeholder={"Akses area gym penuh\nLoker pribadi\nGratis kelas grup"}
                    value={form.benefits}
                    onChange={(e) => setForm({ ...form, benefits: e.target.value })}
                    style={{ ...ADMIN_INPUT_STYLE, resize: "vertical" }}
                  />
                </div>
              </>
            ) : (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="member-form-visits" style={ADMIN_LABEL_STYLE}>
                    Jumlah kunjungan
                  </label>
                  <input
                    id="member-form-visits"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={form.visit_count}
                    onChange={(e) => setForm({ ...form, visit_count: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="member-form-validity" style={ADMIN_LABEL_STYLE}>
                    Masa berlaku (hari)
                  </label>
                  <input
                    id="member-form-validity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={form.validity_days}
                    onChange={(e) => setForm({ ...form, validity_days: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
              </>
            )}

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="member-form-price" style={ADMIN_LABEL_STYLE}>
                Harga (Rp)
              </label>
              <input
                id="member-form-price"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="250000"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                style={ADMIN_INPUT_STYLE}
              />
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowForm(null)}
                style={{ ...ADMIN_SECONDARY_BTN_STYLE, flex: 1 }}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={showForm === "plan" ? savePlan : savePackage}
                style={{ ...ADMIN_PRIMARY_BTN_STYLE, flex: 1, opacity: saving ? 0.65 : 1 }}
              >
                {saving ? "Menyimpan…" : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <AdminLoadingState label="Memuat data member…" count={3} />
      ) : (
        <>
          {tab === "members" && (
            <div>
              {members.length === 0 ? (
                <AdminEmptyState
                  icon={Users}
                  title="Belum ada member terdaftar"
                  description="Buat paket membership terlebih dahulu agar pelanggan bisa mendaftar di venue Anda."
                  actionLabel="Kelola paket membership"
                  onAction={() => setTab("plans")}
                />
              ) : (
                members.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      background: C.surface,
                      borderRadius: 14,
                      padding: 14,
                      border: `1px solid ${C.border}`,
                      marginBottom: 8,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>
                        {m.plans?.name || "Member"}
                      </div>
                      <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                        Berlaku s/d {formatDateId(m.end_date)}
                      </div>
                    </div>
                    <AdminStatusBadge status={m.status} />
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "plans" && (
            <div>
              <button
                type="button"
                onClick={() => openForm("plan")}
                style={{ ...ADMIN_PRIMARY_BTN_STYLE, width: "100%", marginBottom: 12 }}
              >
                <Plus size={16} />
                <span>Tambah Paket Membership</span>
              </button>
              {plans.length === 0 ? (
                <AdminEmptyState
                  icon={Crown}
                  title="Belum ada paket membership"
                  description="Tambahkan paket bulanan atau tahunan agar pelanggan rutin lebih mudah berlangganan."
                  actionLabel="Buat paket pertama"
                  onAction={() => openForm("plan")}
                />
              ) : (
                plans.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: C.surface,
                      borderRadius: 14,
                      padding: 14,
                      border: `1px solid ${C.border}`,
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{p.name}</div>
                        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                          Tingkat {p.tier_level || 1} · {p.billing_cycle === "monthly" ? "Bulanan" : p.billing_cycle === "quarterly" ? "3 Bulan" : "Tahunan"}
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: C.accent, marginTop: 6 }}>
                          {formatRupiah(p.price)}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          aria-label={`Ubah paket ${p.name}`}
                          onClick={() => openForm("plan", p)}
                          style={{ ...ADMIN_ICON_BTN_STYLE, color: C.accent }}
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus paket ${p.name}`}
                          onClick={() => deleteItem("plan", p)}
                          style={{ ...ADMIN_ICON_BTN_STYLE, color: "#F97066" }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "packages" && (
            <div>
              <button
                type="button"
                onClick={() => openForm("package")}
                style={{ ...ADMIN_PRIMARY_BTN_STYLE, width: "100%", marginBottom: 12 }}
              >
                <Plus size={16} />
                <span>Tambah Paket Kunjungan</span>
              </button>
              {packages.length === 0 ? (
                <AdminEmptyState
                  icon={Package}
                  title="Belum ada paket kunjungan"
                  description="Tawarkan kuota 5x atau 10x kunjungan bagi pelanggan yang datang tanpa langganan bulanan."
                  actionLabel="Buat paket kunjungan"
                  onAction={() => openForm("package")}
                />
              ) : (
                packages.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: C.surface,
                      borderRadius: 14,
                      padding: 14,
                      border: `1px solid ${C.border}`,
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{p.name}</div>
                        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                          {p.visit_count}x kunjungan · Berlaku {p.validity_days} hari
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: C.accent, marginTop: 6 }}>
                          {formatRupiah(p.price)}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          aria-label={`Ubah paket ${p.name}`}
                          onClick={() => openForm("package", p)}
                          style={{ ...ADMIN_ICON_BTN_STYLE, color: C.accent }}
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus paket ${p.name}`}
                          onClick={() => deleteItem("package", p)}
                          style={{ ...ADMIN_ICON_BTN_STYLE, color: "#F97066" }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
