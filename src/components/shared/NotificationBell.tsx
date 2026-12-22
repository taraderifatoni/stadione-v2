"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Bell } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { STADIONE_NOTIFICATION_TYPES } from "@/lib/notification/scope"
import type { User as SupaUser } from "@supabase/supabase-js"

type Notif = { id: string; type?: string; title: string; body?: string; is_read: boolean; created_at: string }

const ICONS: Record<string, string> = { booking: "📅", payment: "💳", membership: "👤", raport: "📊", shift: "🏪", default: "🔔" }

/** Bel notifikasi: klik membuka panel pop-up berisi notifikasi terbaru. */
export function NotificationBell({ user, accent = "#FF304F", color = "#C9C8CE", anchor = "fixed" }: { user: SupaUser | null; accent?: string; color?: string; anchor?: "fixed" | "absolute" }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notif[]>([])
  const [loaded, setLoaded] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const userId = user?.id

  const load = useCallback(async () => {
    if (!userId) return
    const supabase = createClient()
    const { data } = await supabase.from("notifications").select("id,type,title,body,is_read,created_at").eq("user_id", userId).in("type", [...STADIONE_NOTIFICATION_TYPES]).order("created_at", { ascending: false }).limit(20)
    setItems((data as Notif[]) || [])
    setLoaded(true)
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    createClient().from("notifications").select("id,type,title,body,is_read,created_at").eq("user_id", userId).in("type", [...STADIONE_NOTIFICATION_TYPES]).order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => { if (!cancelled) { setItems((data as Notif[]) || []); setLoaded(true) } })
    return () => { cancelled = true }
  }, [userId])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent | TouchEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("touchstart", onDown)
    document.addEventListener("keydown", onKey)
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); document.removeEventListener("keydown", onKey) }
  }, [open])

  const unread = items.filter((n) => !n.is_read).length

  async function markAll() {
    if (!userId || unread === 0) return
    await createClient().from("notifications").update({ is_read: true }).eq("user_id", userId).in("type", [...STADIONE_NOTIFICATION_TYPES]).eq("is_read", false)
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })))
  }

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button
        type="button"
        aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => { setOpen((v) => !v); if (!open) load() }}
        style={{ position: "relative", background: "none", border: "none", padding: 6, cursor: "pointer", display: "flex", minWidth: 36, minHeight: 36, alignItems: "center", justifyContent: "center" }}
      >
        <Bell size={21} color={color} />
        {unread > 0 && <span style={{ position: "absolute", top: 3, right: 3, minWidth: 16, height: 16, padding: "0 4px", borderRadius: 8, background: accent, color: "#101010", fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifikasi" style={{ ...(anchor === "fixed" ? { position: "fixed", top: 58, right: 12 } : { position: "absolute", top: "calc(100% + 12px)", right: -60 }), width: "min(92vw, 380px)", maxHeight: "70vh", display: "flex", flexDirection: "column", background: "#1B1B1E", border: "1px solid #3A3A3E", borderRadius: 16, boxShadow: "0 16px 48px rgba(0,0,0,.55)", zIndex: 80, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid #3A3A3E" }}>
            <strong style={{ fontSize: 16, color: "#F8F7F4" }}>Notifikasi</strong>
            {user && unread > 0 && <button type="button" onClick={markAll} style={{ background: "none", border: "none", color: "#F8F7F4", fontWeight: 700, fontSize: 13, cursor: "pointer", textDecoration: "underline", padding: 6 }}>Tandai semua</button>}
          </div>
          <div style={{ overflowY: "auto", flex: 1 }}>
            {!user ? (
              <div style={{ padding: 28, textAlign: "center", color: "#C9C8CE", fontSize: 14 }}>
                Masuk untuk melihat notifikasi booking dan pembayaran.
                <div style={{ marginTop: 14 }}><Link href="/profile" onClick={() => setOpen(false)} style={{ display: "inline-flex", minHeight: 44, alignItems: "center", padding: "0 20px", borderRadius: 999, background: "#F8F7F4", color: "#101010", fontWeight: 700, textDecoration: "none" }}>Masuk</Link></div>
              </div>
            ) : !loaded && items.length === 0 ? (
              <div style={{ padding: 28, textAlign: "center", color: "#C9C8CE", fontSize: 14 }}>Memuat...</div>
            ) : items.length === 0 ? (
              <div style={{ padding: 28, textAlign: "center", color: "#C9C8CE", fontSize: 14 }}>Belum ada notifikasi</div>
            ) : (
              items.map((n) => (
                <div key={n.id} style={{ display: "flex", gap: 12, padding: "12px 16px", borderBottom: "1px solid #26262A", background: n.is_read ? "transparent" : "#26262A" }}>
                  <span aria-hidden="true" style={{ fontSize: 18, marginTop: 1 }}>{ICONS[n.type || ""] || ICONS.default}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: n.is_read ? 500 : 700, color: "#F8F7F4" }}>{n.title}</span>
                      <span style={{ fontSize: 11, color: "#9A99A1", flexShrink: 0 }}>{new Date(n.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    {n.body && <div style={{ fontSize: 13, color: "#C9C8CE", marginTop: 2 }}>{n.body}</div>}
                  </div>
                  {!n.is_read && <span aria-label="Belum dibaca" style={{ width: 8, height: 8, borderRadius: 4, background: accent, marginTop: 6, flexShrink: 0 }} />}
                </div>
              ))
            )}
          </div>
          {user && (
            <Link href="/notifications" onClick={() => setOpen(false)} style={{ padding: 14, textAlign: "center", fontWeight: 700, fontSize: 14, color: "#F8F7F4", textDecoration: "none", borderTop: "1px solid #3A3A3E" }}>Lihat semua</Link>
          )}
        </div>
      )}
    </div>
  )
}
