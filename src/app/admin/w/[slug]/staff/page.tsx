"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { UserPlus, Users, X } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatRoleLabel } from "@/components/admin/admin-helpers"
import {
  ADMIN_ICON_BTN_STYLE,
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingState,
} from "@/components/admin/AdminUI"

interface StaffRoleRow {
  user_id: string
  role: string
}

interface VenueIdRef {
  id: string
}

export default function WorkspaceStaff() {
  const { slug } = useParams<{ slug: string }>()
  const [staff, setStaff] = useState<StaffRoleRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showInvite, setShowInvite] = useState(false)
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("staff")
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")
  const [venue, setVenue] = useState<VenueIdRef | null>(null)
  const [userNames, setUserNames] = useState<Record<string, string>>({})

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from("venues")
      .select("id")
      .eq("slug", slug)
      .single()
      .then(async ({ data: v }) => {
        if (!v) {
          setLoading(false)
          return
        }
        const venueRef = v as VenueIdRef
        setVenue(venueRef)
        const { data: roles } = await supabase.from("venue_roles").select("user_id, role").eq("venue_id", venueRef.id)
        const roleList = Array.isArray(roles) ? (roles as StaffRoleRow[]) : []
        setStaff(roleList)
        setLoading(false)

        if (roleList.length) {
          const { data: { session } } = await supabase.auth.getSession()
          if (session) {
            for (const r of roleList) {
              try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/auth/users?select=email,raw_user_meta_data&id=eq.${r.user_id}`, {
                  headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${session.access_token}` },
                })
                const users = (await res.json()) as Array<{ email?: string; raw_user_meta_data?: { name?: string } }>
                if (Array.isArray(users) && users[0]) {
                  setUserNames((prev) => ({
                    ...prev,
                    [r.user_id]: users[0].raw_user_meta_data?.name || users[0].email || r.user_id.slice(0, 8),
                  }))
                }
              } catch {
                // Abaikan bila endpoint auth/users tidak tersedia
              }
            }
          }
        }
      })
  }, [slug])

  async function handleInvite() {
    if (!email.trim() || !venue) {
      setErr("Masukkan alamat email staf terlebih dahulu.")
      return
    }
    setSending(true)
    setErr("")
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      const res = await fetch("/api/staff/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), venueId: venue.id, role, invitedBy: user?.id }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok || data.error) {
        setErr(data.error || "Gagal mengirim undangan staf.")
      } else {
        setMsg(`Undangan dikirim ke ${email.trim()}.`)
        setEmail("")
        setShowInvite(false)
        setTimeout(() => setMsg(""), 3500)
      }
    } catch {
      setErr("Gagal terhubung ke server.")
    } finally {
      setSending(false)
    }
  }

  return (
    <div style={{ padding: 16 }}>
      {loading ? (
        <AdminLoadingState label="Memuat daftar staf…" count={3} />
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Users size={16} color={C.primaryLight} />
              <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{staff.length} staf terdaftar</span>
            </div>
            {!showInvite && staff.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setErr("")
                  setShowInvite(true)
                }}
                style={ADMIN_PRIMARY_BTN_STYLE}
              >
                <UserPlus size={16} />
                <span>Undang staf</span>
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
          {err && <AdminErrorBanner message={err} />}

          {showInvite && (
            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: 16,
                border: `1px solid ${C.border}`,
                marginBottom: 16,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>Undang staf baru</span>
                <button
                  type="button"
                  aria-label="Tutup form undang staf"
                  onClick={() => setShowInvite(false)}
                  style={ADMIN_ICON_BTN_STYLE}
                >
                  <X size={18} />
                </button>
              </div>
              <div style={{ marginBottom: 12 }}>
                <label htmlFor="workspace-staff-email" style={ADMIN_LABEL_STYLE}>
                  Email staf
                </label>
                <input
                  id="workspace-staff-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={ADMIN_INPUT_STYLE}
                />
              </div>
              <div style={{ marginBottom: 14 }}>
                <label htmlFor="workspace-staff-role" style={ADMIN_LABEL_STYLE}>
                  Peran
                </label>
                <select
                  id="workspace-staff-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  style={ADMIN_INPUT_STYLE}
                >
                  <option value="staff">Staf</option>
                  <option value="manager">Manajer</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleInvite}
                disabled={sending || !email.trim()}
                style={{
                  ...ADMIN_PRIMARY_BTN_STYLE,
                  width: "100%",
                  opacity: sending || !email.trim() ? 0.65 : 1,
                }}
              >
                {sending ? "Mengirim…" : "Kirim undangan"}
              </button>
            </div>
          )}

          {staff.length === 0 ? (
            <AdminEmptyState
              icon={Users}
              title="Belum ada staf"
              description="Undang manajer atau staf operasional untuk membantu memantau booking dan member venue."
              actionLabel="Undang staf baru"
              onAction={() => setShowInvite(true)}
            />
          ) : (
            staff.map((s, i) => (
              <div
                key={`${s.user_id || "staff"}-${i}`}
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
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: C.text,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {userNames[s.user_id] || `Anggota staf #${i + 1}`}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: "4px 10px",
                    borderRadius: 6,
                    background: s.role === "owner" ? C.dangerBg : s.role === "manager" ? C.successBg : `${C.primary}22`,
                    color: s.role === "owner" ? "#F97066" : s.role === "manager" ? "#4CAF50" : C.primaryLight,
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {formatRoleLabel(s.role)}
                </span>
              </div>
            ))
          )}
        </>
      )}
    </div>
  )
}
