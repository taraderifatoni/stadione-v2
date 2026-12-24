"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { BookOpen, Edit3, GraduationCap, Plus, Trash2, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { buildWorkspaceHref, formatRupiah } from "@/components/admin/admin-helpers"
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

interface AcademyInfo {
  id: string
  name: string
}

interface ProgramRow {
  id: string
  name: string
  schedule?: string | null
  price?: number | null
  max_capacity?: number | null
  description?: string | null
  is_active?: boolean | null
}

interface CoachRow {
  id: string
  name: string
  specialization?: string | null
  contact?: string | null
  is_active?: boolean | null
}

interface StudentRow {
  id: string
  name: string
  age_group?: string | null
  status?: string | null
}

interface AcademyFormState {
  name: string
  schedule: string
  price: string
  max_capacity: string
  description: string
  specialization: string
  contact: string
  is_active: boolean
}

const EMPTY_FORM: AcademyFormState = {
  name: "",
  schedule: "",
  price: "",
  max_capacity: "",
  description: "",
  specialization: "",
  contact: "",
  is_active: true,
}

export default function WorkspaceAcademy() {
  const { slug } = useParams<{ slug: string }>()
  const [venue, setVenue] = useState<VenueRef | null>(null)
  const [academy, setAcademy] = useState<AcademyInfo | null>(null)
  const [programs, setPrograms] = useState<ProgramRow[]>([])
  const [coaches, setCoaches] = useState<CoachRow[]>([])
  const [students, setStudents] = useState<StudentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<"programs" | "coaches" | "students">("programs")
  const [showForm, setShowForm] = useState<"program" | "coach" | null>(null)
  const [editItem, setEditItem] = useState<ProgramRow | CoachRow | null>(null)
  const [form, setForm] = useState<AcademyFormState>(EMPTY_FORM)
  const [formErr, setFormErr] = useState("")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("venues")
      .select("id, name")
      .eq("slug", slug)
      .single()
      .then(async ({ data: v }) => {
        if (!v) {
          setLoading(false)
          return
        }
        const venueRef = v as VenueRef
        setVenue(venueRef)
        const { data: a } = await supabase.from("academies").select("*").eq("venue_id", venueRef.id).single()
        const academyInfo = (a as AcademyInfo | null) || null
        setAcademy(academyInfo)
        if (academyInfo) {
          const [p, c, s] = await Promise.all([
            supabase.from("programs").select("*").eq("academy_id", academyInfo.id).order("created_at", { ascending: false }),
            supabase.from("coaches").select("*").eq("venue_id", venueRef.id).order("created_at", { ascending: false }),
            supabase.from("students").select("*").eq("academy_id", academyInfo.id).order("created_at", { ascending: false }).limit(30),
          ])
          setPrograms(Array.isArray(p.data) ? (p.data as ProgramRow[]) : [])
          setCoaches(Array.isArray(c.data) ? (c.data as CoachRow[]) : [])
          setStudents(Array.isArray(s.data) ? (s.data as StudentRow[]) : [])
        }
        setLoading(false)
      })
  }, [slug])

  async function createAcademy() {
    if (!venue) return
    setSaving(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from("academies")
      .insert({ venue_id: venue.id, name: `Akademi ${venue.name}` })
      .select()
      .single()
    setSaving(false)
    if (error) {
      setFormErr(error.message)
      return
    }
    setAcademy(data as AcademyInfo)
    setMsg("Akademi berhasil dibuat.")
    setTimeout(() => setMsg(""), 3000)
  }

  function openForm(type: "program" | "coach", item?: ProgramRow | CoachRow) {
    setFormErr("")
    setEditItem(item || null)
    if (type === "program") {
      const prog = item as ProgramRow | undefined
      setForm(
        prog
          ? {
              ...EMPTY_FORM,
              name: prog.name || "",
              schedule: prog.schedule || "",
              price: String(prog.price ?? ""),
              max_capacity: prog.max_capacity != null ? String(prog.max_capacity) : "",
              description: prog.description || "",
              is_active: prog.is_active ?? true,
            }
          : EMPTY_FORM
      )
    } else {
      const coach = item as CoachRow | undefined
      setForm(
        coach
          ? {
              ...EMPTY_FORM,
              name: coach.name || "",
              specialization: coach.specialization || "",
              contact: coach.contact || "",
              is_active: coach.is_active ?? true,
            }
          : EMPTY_FORM
      )
    }
    setShowForm(type)
  }

  async function saveItem() {
    if (!academy || !venue) return
    if (!form.name.trim()) {
      setFormErr(showForm === "program" ? "Nama program wajib diisi." : "Nama pelatih wajib diisi.")
      return
    }
    setSaving(true)
    setFormErr("")
    const supabase = createClient()
    if (showForm === "program") {
      const data = {
        name: form.name.trim(),
        schedule: form.schedule.trim(),
        description: form.description.trim(),
        is_active: form.is_active,
        academy_id: academy.id,
        price: Number(form.price) || 0,
        max_capacity: Number(form.max_capacity) || null,
      }
      const res = editItem
        ? await supabase.from("programs").update(data).eq("id", editItem.id)
        : await supabase.from("programs").insert(data)
      if (res.error) {
        setSaving(false)
        setFormErr(res.error.message || "Gagal menyimpan program.")
        return
      }
      const { data: p } = await supabase
        .from("programs")
        .select("*")
        .eq("academy_id", academy.id)
        .order("created_at", { ascending: false })
      setPrograms(Array.isArray(p) ? (p as ProgramRow[]) : [])
    } else {
      const data = {
        name: form.name.trim(),
        specialization: form.specialization.trim(),
        contact: form.contact.trim(),
        is_active: form.is_active,
        venue_id: venue.id,
      }
      const res = editItem
        ? await supabase.from("coaches").update(data).eq("id", editItem.id)
        : await supabase.from("coaches").insert(data)
      if (res.error) {
        setSaving(false)
        setFormErr(res.error.message || "Gagal menyimpan pelatih.")
        return
      }
      const { data: c } = await supabase
        .from("coaches")
        .select("*")
        .eq("venue_id", venue.id)
        .order("created_at", { ascending: false })
      setCoaches(Array.isArray(c) ? (c as CoachRow[]) : [])
    }
    setSaving(false)
    setShowForm(null)
    setMsg("Data berhasil disimpan.")
    setTimeout(() => setMsg(""), 2500)
  }

  async function deleteItem(type: "program" | "coach", item: ProgramRow | CoachRow) {
    const label = type === "program" ? "program" : "pelatih"
    if (!window.confirm(`Hapus ${label} "${item.name}"? Tindakan ini tidak bisa dibatalkan.`)) return
    const supabase = createClient()
    await supabase.from(type === "program" ? "programs" : "coaches").delete().eq("id", item.id)
    if (type === "program") setPrograms((prev) => prev.filter((p) => p.id !== item.id))
    else setCoaches((prev) => prev.filter((c) => c.id !== item.id))
    setMsg(`${type === "program" ? "Program" : "Pelatih"} berhasil dihapus.`)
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
    textAlign: "center" as const,
  })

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
            textAlign: "center",
            marginBottom: 12,
          }}
        >
          {msg}
        </div>
      )}
      {formErr && !showForm && <AdminErrorBanner message={formErr} />}

      {loading ? (
        <AdminLoadingState label="Memuat data akademi…" count={3} />
      ) : !academy ? (
        <AdminEmptyState
          icon={GraduationCap}
          title="Belum ada akademi di venue ini"
          description="Aktifkan akademi untuk mengelola program latihan, pelatih, dan rapor perkembangan murid."
          actionLabel={saving ? "Membuat…" : "Buat Akademi"}
          onAction={createAcademy}
        />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginBottom: 14 }}>
            {[
              { icon: BookOpen, label: "Program", value: programs.length },
              { icon: Users, label: "Pelatih", value: coaches.length },
              { icon: GraduationCap, label: "Murid", value: students.length },
            ].map((stat) => (
              <div
                key={stat.label}
                style={{
                  background: C.surface,
                  borderRadius: 14,
                  padding: "12px 8px",
                  border: `1px solid ${C.border}`,
                  textAlign: "center",
                }}
              >
                <stat.icon size={18} color={C.accent} style={{ margin: "0 auto 4px", display: "block" }} />
                <div style={{ fontSize: 18, fontWeight: 700, color: C.accent }}>{stat.value}</div>
                <div style={{ fontSize: 12, color: C.textMuted }}>{stat.label}</div>
              </div>
            ))}
          </div>

          <div
            role="tablist"
            aria-label="Kategori akademi"
            style={{
              display: "flex",
              gap: 4,
              marginBottom: 14,
              background: C.surface,
              borderRadius: 12,
              padding: 4,
              border: `1px solid ${C.border}`,
            }}
          >
            <button type="button" role="tab" aria-selected={tab === "programs"} onClick={() => setTab("programs")} style={tabStyle(tab === "programs")}>
              Program
            </button>
            <button type="button" role="tab" aria-selected={tab === "coaches"} onClick={() => setTab("coaches")} style={tabStyle(tab === "coaches")}>
              Pelatih
            </button>
            <button type="button" role="tab" aria-selected={tab === "students"} onClick={() => setTab("students")} style={tabStyle(tab === "students")}>
              Murid
            </button>
          </div>

          {(tab === "programs" || tab === "coaches") && (
            <button
              type="button"
              onClick={() => openForm(tab === "programs" ? "program" : "coach")}
              style={{ ...ADMIN_PRIMARY_BTN_STYLE, width: "100%", marginBottom: 12 }}
            >
              <Plus size={16} />
              <span>Tambah {tab === "programs" ? "Program" : "Pelatih"}</span>
            </button>
          )}

          {tab === "programs" &&
            (programs.length === 0 ? (
              <AdminEmptyState
                icon={BookOpen}
                title="Belum ada program latihan"
                description="Tambahkan jadwal kelas latihan beserta biaya dan kuota peserta."
                actionLabel="Tambah program"
                onAction={() => openForm("program")}
              />
            ) : (
              programs.map((p) => (
                <div
                  key={p.id}
                  style={{
                    background: C.surface,
                    borderRadius: 14,
                    padding: 14,
                    border: `1px solid ${C.border}`,
                    marginBottom: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{p.name}</div>
                    <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                      {p.schedule || "Jadwal belum diatur"} · Kapasitas {p.max_capacity || "tanpa batas"}
                    </div>
                    {Number(p.price) > 0 && (
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.accent, marginTop: 4 }}>
                        {formatRupiah(p.price)}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      aria-label={`Ubah program ${p.name}`}
                      onClick={() => openForm("program", p)}
                      style={{ ...ADMIN_ICON_BTN_STYLE, color: C.accent }}
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus program ${p.name}`}
                      onClick={() => deleteItem("program", p)}
                      style={{ ...ADMIN_ICON_BTN_STYLE, color: "#F97066" }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            ))}

          {tab === "coaches" &&
            (coaches.length === 0 ? (
              <AdminEmptyState
                icon={Users}
                title="Belum ada pelatih"
                description="Catat profil pelatih beserta spesialisasi dan nomor kontak yang bisa dihubungi."
                actionLabel="Tambah pelatih"
                onAction={() => openForm("coach")}
              />
            ) : (
              coaches.map((c) => (
                <div
                  key={c.id}
                  style={{
                    background: C.surface,
                    borderRadius: 14,
                    padding: 14,
                    border: `1px solid ${C.border}`,
                    marginBottom: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{c.name}</div>
                    <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                      {c.specialization || "Umum"} · {c.contact || "Belum ada kontak"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      aria-label={`Ubah pelatih ${c.name}`}
                      onClick={() => openForm("coach", c)}
                      style={{ ...ADMIN_ICON_BTN_STYLE, color: C.accent }}
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus pelatih ${c.name}`}
                      onClick={() => deleteItem("coach", c)}
                      style={{ ...ADMIN_ICON_BTN_STYLE, color: "#F97066" }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            ))}

          {tab === "students" &&
            (students.length === 0 ? (
              <AdminEmptyState
                icon={GraduationCap}
                title="Belum ada murid terdaftar"
                description="Murid yang mendaftar ke program akademi venue Anda akan muncul di sini."
              />
            ) : (
              students.map((s) => (
                <div
                  key={s.id}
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
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{s.name}</div>
                    <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                      {s.age_group || "Semua umur"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
                    <Link
                      href={`${buildWorkspaceHref(slug, "academy/report")}?student=${encodeURIComponent(s.id)}`}
                      style={{
                        ...ADMIN_SECONDARY_BTN_STYLE,
                        padding: "0 14px",
                        fontSize: 13,
                      }}
                    >
                      Rapor
                    </Link>
                    <AdminStatusBadge status={s.status} />
                  </div>
                </div>
              ))
            ))}
        </>
      )}

      {showForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editItem ? "Ubah data akademi" : "Tambah data akademi"}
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
              {editItem ? "Ubah" : "Tambah"} {showForm === "program" ? "Program" : "Pelatih"}
            </div>
            {formErr && <AdminErrorBanner message={formErr} />}

            <div style={{ marginBottom: 12 }}>
              <label htmlFor="academy-form-name" style={ADMIN_LABEL_STYLE}>
                Nama {showForm === "program" ? "program" : "pelatih"}
              </label>
              <input
                id="academy-form-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={ADMIN_INPUT_STYLE}
              />
            </div>

            {showForm === "program" ? (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="academy-form-schedule" style={ADMIN_LABEL_STYLE}>
                    Jadwal latihan
                  </label>
                  <input
                    id="academy-form-schedule"
                    type="text"
                    value={form.schedule}
                    onChange={(e) => setForm({ ...form, schedule: e.target.value })}
                    placeholder="Senin & Rabu 16:00–18:00"
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="academy-form-price" style={ADMIN_LABEL_STYLE}>
                    Biaya (Rp)
                  </label>
                  <input
                    id="academy-form-price"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="academy-form-capacity" style={ADMIN_LABEL_STYLE}>
                    Kapasitas maksimal
                  </label>
                  <input
                    id="academy-form-capacity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={form.max_capacity}
                    onChange={(e) => setForm({ ...form, max_capacity: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label htmlFor="academy-form-desc" style={ADMIN_LABEL_STYLE}>
                    Deskripsi singkat
                  </label>
                  <textarea
                    id="academy-form-desc"
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    style={{ ...ADMIN_INPUT_STYLE, resize: "vertical" }}
                  />
                </div>
              </>
            ) : (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label htmlFor="academy-coach-spec" style={ADMIN_LABEL_STYLE}>
                    Spesialisasi
                  </label>
                  <input
                    id="academy-coach-spec"
                    type="text"
                    placeholder="Contoh: Futsal U-12, Bulutangkis"
                    value={form.specialization}
                    onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label htmlFor="academy-coach-contact" style={ADMIN_LABEL_STYLE}>
                    Nomor telepon / WA
                  </label>
                  <input
                    id="academy-coach-contact"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="08xxxxxxxxxx"
                    value={form.contact}
                    onChange={(e) => setForm({ ...form, contact: e.target.value })}
                    style={ADMIN_INPUT_STYLE}
                  />
                </div>
              </>
            )}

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
                onClick={saveItem}
                style={{ ...ADMIN_PRIMARY_BTN_STYLE, flex: 1, opacity: saving ? 0.65 : 1 }}
              >
                {saving ? "Menyimpan…" : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
