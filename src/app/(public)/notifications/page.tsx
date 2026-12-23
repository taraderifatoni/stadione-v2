"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronLeft,
  CreditCard,
  FileText,
  Store,
  UserCheck,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { STADIONE_NOTIFICATION_TYPES } from "@/lib/notification/scope"
import { TopBar } from "@/components/shared/TopBar"
import { S } from "@/lib/design"
import "../home.css"
import "../account.css"

interface NotificationRow {
  id: string
  type: string
  title: string
  body: string
  is_read: boolean
  created_at: string
}

function renderNotifIcon(type: string) {
  if (type.startsWith("booking") || type.startsWith("waitlist") || type.startsWith("session")) {
    return <Calendar size={18} aria-hidden="true" />
  }
  if (type.startsWith("payment") || type.startsWith("refund")) {
    return <CreditCard size={18} aria-hidden="true" />
  }
  if (type.startsWith("membership") || type.startsWith("checkin") || type.startsWith("enrollment")) {
    return <UserCheck size={18} aria-hidden="true" />
  }
  if (type.startsWith("raport") || type.startsWith("attendance")) {
    return <FileText size={18} aria-hidden="true" />
  }
  if (type.startsWith("shift") || type.startsWith("venue")) {
    return <Store size={18} aria-hidden="true" />
  }
  return <Bell size={18} aria-hidden="true" />
}

function formatNotifTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) {
    return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
  }
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short" })
}

export default function NotificationsPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [notifs, setNotifs] = useState<NotificationRow[]>([])
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const { data } = await supabase.auth.getUser()
        if (!active) return
        if (!data.user) {
          setLoading(false)
          return
        }
        setUser(data.user)
        const { data: rows } = await supabase
          .from("notifications")
          .select("id, type, title, body, is_read, created_at")
          .eq("user_id", data.user.id)
          .in("type", [...STADIONE_NOTIFICATION_TYPES])
          .order("created_at", { ascending: false })
          .limit(50)
        if (!active) return
        setNotifs((rows as NotificationRow[] | null) || [])
      } catch {
        if (active) setNotifs([])
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [supabase])

  async function markRead(id: string) {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .in("type", [...STADIONE_NOTIFICATION_TYPES])
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)))
  }

  async function markAllRead() {
    if (!user) return
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .in("type", [...STADIONE_NOTIFICATION_TYPES])
      .eq("is_read", false)
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })))
  }

  const unreadCount = notifs.filter((n) => !n.is_read).length

  return (
    <div className="bk-home">
      <TopBar
        mobileOnly
        title="Notifikasi"
        left={
          <button
            type="button"
            aria-label="Kembali"
            onClick={() => router.back()}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "inline-flex", alignItems: "center" }}
          >
            <ChevronLeft size={22} color={S.text} />
          </button>
        }
      />

      <div className="ak-page">
        <div className="bk-wrap">
          <div className="ak-shell">
            <header className="ak-header">
              <div>
                <p className="bk-kicker">Akun / Kabar</p>
                <h1 className="ak-title">Notifikasi</h1>
                <p className="ak-sub">
                  Kabar terbaru seputar booking lapangan dan pembayaranmu.
                </p>
              </div>
              {unreadCount > 0 && (
                <button type="button" className="ak-btn-ghost" onClick={markAllRead}>
                  <CheckCheck size={16} aria-hidden="true" />
                  <span>Tandai semua dibaca</span>
                </button>
              )}
            </header>

            {loading ? (
              <div className="ak-loading" aria-busy="true" aria-live="polite">
                <p className="ak-loading-text">Memuat notifikasi…</p>
                <div className="ak-skeleton" />
                <div className="ak-skeleton" />
              </div>
            ) : notifs.length === 0 ? (
              <div className="ak-empty">
                <div className="ak-empty-icon" aria-hidden="true">
                  <Bell size={28} />
                </div>
                <h2 className="ak-empty-title">Belum ada aktivitas</h2>
                <p className="ak-empty-copy">
                  Belum ada kabar. Booking dan pembayaranmu akan muncul di sini.
                </p>
                <Link href="/venues" className="bk-btn bk-btn-primary">
                  Cari lapangan
                </Link>
              </div>
            ) : (
              <div className="ak-list">
                {notifs.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.is_read) void markRead(n.id)
                    }}
                    className={`ak-notif${n.is_read ? " ak-notif-read" : ""}`}
                  >
                    <div className="ak-notif-icon">{renderNotifIcon(n.type)}</div>
                    <div className="ak-notif-body">
                      <div className="ak-notif-top">
                        <span className="ak-notif-title">{n.title}</span>
                        <span className="ak-notif-time">{formatNotifTime(n.created_at)}</span>
                      </div>
                      {n.body && <p className="ak-notif-text">{n.body}</p>}
                    </div>
                    {!n.is_read && <span className="ak-notif-dot" aria-label="Belum dibaca" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
