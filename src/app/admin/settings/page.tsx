"use client"

import { useEffect, useState } from "react"
import { Plus } from "lucide-react"
import { C } from "@/lib/design"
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

interface AnnouncementRow {
  id: string
  title: string
  body?: string | null
}

async function fetchAnnouncements(): Promise<{ items: AnnouncementRow[]; error: string }> {
  try {
    const r = await fetch("/api/admin/announcements")
    const data = await r.json().catch(() => ({}))
    if (!r.ok) {
      return { items: [], error: (data as { error?: string }).error || "Gagal memuat daftar pengumuman." }
    }
    return { items: Array.isArray(data) ? (data as AnnouncementRow[]) : [], error: "" }
  } catch {
    return { items: [], error: "Gagal terhubung ke server." }
  }
}

export default function AdminSettings() {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    let live = true
    fetchAnnouncements().then((res) => {
      if (!live) return
      setAnnouncements(res.items)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [])

  async function create() {
    if (!title.trim()) {
      setError("Judul pengumuman wajib diisi.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), type: "info" }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError((data as { error?: string }).error || "Gagal membuat pengumuman.")
        return
      }
      const next = await fetchAnnouncements()
      setAnnouncements(next.items)
      setError(next.error)
      setShowForm(false)
      setTitle("")
      setBody("")
      setMsg("Pengumuman berhasil dibuat.")
      setTimeout(() => setMsg(""), 3000)
    } catch {
      setError("Gagal terhubung ke server.")
    } finally {
      setSaving(false)
    }
  }

  const columns: AdminColumn<AnnouncementRow>[] = [
    { key: "title", label: "Judul", render: (a) => <span style={{ fontWeight: 600 }}>{a.title}</span> },
    { key: "body", label: "Isi", render: (a) => <span style={{ color: C.textSec }}>{a.body || "-"}</span> },
  ]

  return (
    <div style={{ padding: "20px 24px 40px" }}>
      <AdminPageHeader
        title="Pengumuman"
        subtitle="Kabar untuk seluruh pengelola venue"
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
              Buat pengumuman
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
          <div style={{ marginBottom: 12 }}>
            <label htmlFor="announcement-title" style={ADMIN_LABEL_STYLE}>
              Judul
            </label>
            <input id="announcement-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} style={ADMIN_INPUT_STYLE} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label htmlFor="announcement-body" style={ADMIN_LABEL_STYLE}>
              Isi pengumuman
            </label>
            <textarea id="announcement-body" rows={3} value={body} onChange={(e) => setBody(e.target.value)} style={{ ...ADMIN_INPUT_STYLE, resize: "vertical" }} />
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setShowForm(false)} style={ADMIN_SECONDARY_BTN_STYLE}>
              Batal
            </button>
            <button type="button" disabled={saving} onClick={create} style={{ ...ADMIN_PRIMARY_BTN_STYLE, opacity: saving ? 0.65 : 1 }}>
              {saving ? "Menyimpan…" : "Terbitkan"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <AdminLoadingState label="Memuat pengumuman…" count={2} />
      ) : (
        <AdminDataTable columns={columns} rows={announcements} emptyText="Belum ada pengumuman." />
      )}
    </div>
  )
}
