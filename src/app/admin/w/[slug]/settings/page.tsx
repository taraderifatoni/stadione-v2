"use client"

import { useState } from "react"
import { Send, Settings, Users } from "lucide-react"
import { useVenue } from "../layout"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { formatRoleLabel } from "@/components/admin/admin-helpers"
import {
  ADMIN_INPUT_STYLE,
  ADMIN_LABEL_STYLE,
  ADMIN_PRIMARY_BTN_STYLE,
  AdminErrorBanner,
} from "@/components/admin/AdminUI"

export default function WorkspaceSettings() {
  const ctx = useVenue()
  const supabase = createClient()
  const [msg, setMsg] = useState("")
  const [err, setErr] = useState("")
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState("staff")
  const [sending, setSending] = useState(false)

  if (!ctx) return null
  const venue = ctx.venue

  async function sendInvite() {
    if (!inviteEmail.trim()) {
      setErr("Masukkan alamat email staf terlebih dahulu.")
      return
    }
    setSending(true)
    setErr("")
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const res = await fetch("/api/staff/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          venueId: venue.id,
          role: inviteRole,
          invitedBy: user?.id,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setMsg(`Undangan dikirim ke ${inviteEmail.trim()}.`)
        setInviteEmail("")
        setTimeout(() => setMsg(""), 4000)
      } else {
        setErr(data.error || "Gagal mengirim undangan.")
      }
    } catch {
      setErr("Gagal terhubung ke server.")
    } finally {
      setSending(false)
    }
  }

  const infoRows = [
    { label: "Nama venue", value: venue.name || "-" },
    { label: "Alamat tautan", value: venue.slug || "-" },
    { label: "Kota", value: venue.city || "Kota belum diisi" },
    { label: "Peran Anda", value: formatRoleLabel(ctx.role), highlight: true },
  ]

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
      {err && <AdminErrorBanner message={err} />}

      <div
        style={{
          background: C.surface,
          borderRadius: 14,
          padding: 16,
          border: `1px solid ${C.border}`,
          marginBottom: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <Settings size={18} color={C.primaryLight} />
          <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>Informasi Venue</span>
        </div>
        {infoRows.map((row) => (
          <div
            key={row.label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 12,
              padding: "6px 0",
            }}
          >
            <span style={{ fontSize: 13, color: C.textMuted, flexShrink: 0 }}>{row.label}</span>
            <span
              style={{
                fontSize: 13,
                fontWeight: row.highlight ? 700 : 500,
                color: row.highlight ? C.accent : C.text,
                textAlign: "right",
                wordBreak: "break-word",
              }}
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>

      <div style={{ background: C.surface, borderRadius: 14, padding: 16, border: `1px solid ${C.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <Users size={18} color={C.primaryLight} />
          <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>Undang Staf</span>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="settings-invite-email" style={ADMIN_LABEL_STYLE}>
            Email staf
          </label>
          <input
            id="settings-invite-email"
            type="email"
            autoComplete="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="nama@email.com"
            style={ADMIN_INPUT_STYLE}
          />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="settings-invite-role" style={ADMIN_LABEL_STYLE}>
            Peran
          </label>
          <select
            id="settings-invite-role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            style={ADMIN_INPUT_STYLE}
          >
            <option value="staff">Staf</option>
            <option value="manager">Manajer</option>
          </select>
        </div>
        <button
          type="button"
          onClick={sendInvite}
          disabled={sending}
          style={{ ...ADMIN_PRIMARY_BTN_STYLE, width: "100%", opacity: sending ? 0.65 : 1 }}
        >
          <Send size={15} />
          <span>{sending ? "Mengirim…" : "Kirim Undangan"}</span>
        </button>
      </div>
    </div>
  )
}
