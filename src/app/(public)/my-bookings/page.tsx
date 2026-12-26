"use client"

import { loginUrl } from "@/lib/auth-redirect"
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  Clock,
  History,
  MapPin,
  Receipt,
  XCircle,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { TopBar } from "@/components/shared/TopBar"
import { notifyBookingCancelled } from "@/lib/notification/triggers"
import {
  groupBookings,
  resolveBookingPlace,
  type BookingLike,
} from "@/lib/booking/group-bookings"
import "../home.css"
import "../account.css"

type TabKey = "upcoming" | "history" | "payments"

interface BookingRow extends BookingLike {
  venue_id?: string
  court_slot_id?: string
  total_hours?: number
}

function formatBookingDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || "").trim())
  if (!match) return dateStr || "-"
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return d.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

function formatTimeRange(start?: string | null, end?: string | null): string {
  const s = start ? start.substring(0, 5) : ""
  const e = end ? end.substring(0, 5) : ""
  if (s && e) return `${s} – ${e}`
  return s || e || "-"
}

function formatPrice(amount: number | string | null | undefined): string {
  const value = Number(amount || 0)
  return `Rp ${Number.isFinite(value) ? value.toLocaleString("id-ID") : "0"}`
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "confirmed":
    case "paid":
      return "ak-badge ak-badge-confirmed"
    case "pending":
      return "ak-badge ak-badge-pending"
    case "ongoing":
      return "ak-badge ak-badge-ongoing"
    case "completed":
      return "ak-badge ak-badge-completed"
    case "cancelled":
    case "refunded":
      return "ak-badge ak-badge-cancelled"
    default:
      return "ak-badge ak-badge-completed"
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case "confirmed":
    case "paid":
      return "Dikonfirmasi"
    case "pending":
      return "Menunggu pembayaran"
    case "ongoing":
      return "Sedang main"
    case "completed":
      return "Selesai"
    case "cancelled":
      return "Dibatalkan"
    case "refunded":
      return "Dana dikembalikan"
    default:
      return "Terjadwal"
  }
}

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingRow[]>([])
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<TabKey>("upcoming")
  const [cancelTarget, setCancelTarget] = useState<BookingRow | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  const loadBookings = useCallback(
    async (uid: string) => {
      setLoading(true)
      const { data } = await supabase
        .from("bookings")
        .select("*, venues(name, slug), court_slots(court_id, courts(name, venues(name, slug)))")
        .eq("user_id", uid)
        .order("booking_date", { ascending: false })
        .limit(50)
      const rows = (data as BookingRow[] | null) || []
      setBookings(rows)
      setLoading(false)

      // Webhook backup: ask the server to reconcile unpaid bookings with DOKU, then refresh if any changed.
      const pending = rows.filter((b) => b.status === "pending").slice(0, 5)
      if (pending.length) {
        const results = await Promise.all(
          pending.map((b) =>
            fetch(`/api/payment/status?bookingId=${b.id}`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          )
        )
        if (results.some((r, i) => r && r.bookingStatus && r.bookingStatus !== pending[i].status)) {
          const { data: fresh } = await supabase
            .from("bookings")
            .select("*, venues(name, slug), court_slots(court_id, courts(name, venues(name, slug)))")
            .eq("user_id", uid)
            .order("booking_date", { ascending: false })
            .limit(50)
          setBookings((fresh as BookingRow[] | null) || [])
        }
      }
    },
    [supabase]
  )

  useEffect(() => {
    let active = true
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return
        if (!data.user) {
          router.replace(loginUrl("/my-bookings"))
          return
        }
        setUser(data.user)
        void loadBookings(data.user.id)
      })
      .catch(() => {
        if (active) router.replace(loginUrl("/my-bookings"))
      })
    return () => {
      active = false
    }
  }, [supabase, router, loadBookings])

  useEffect(() => {
    if (!cancelTarget) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !cancelling) {
        setCancelTarget(null)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [cancelTarget, cancelling])

  async function cancelBooking(b: BookingRow) {
    if (!user) return
    const place = resolveBookingPlace(b)
    await supabase.from("bookings").update({ status: "cancelled" }).eq("id", b.id)
    notifyBookingCancelled(user.id, place.courtName || "Lapangan")
    loadBookings(user.id)
  }

  async function handleConfirmCancel() {
    if (!cancelTarget || cancelling) return
    setCancelling(true)
    try {
      await cancelBooking(cancelTarget)
      setCancelTarget(null)
    } finally {
      setCancelling(false)
    }
  }

  const grouped = useMemo(() => groupBookings(bookings, new Date()), [bookings])

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "upcoming", label: "Akan datang", count: grouped.upcoming.length },
    { key: "history", label: "Selesai dan dibatalkan", count: grouped.history.length },
    { key: "payments", label: "Pembayaran", count: grouped.payments.length },
  ]

  function renderBookingCard(b: BookingRow) {
    const place = resolveBookingPlace(b)
    const canCancel = b.status === "pending" || b.status === "confirmed"
    const heading = place.venueName || place.courtName

    return (
      <article key={b.id} className="ak-card">
        <div className="ak-card-top">
          <div style={{ minWidth: 0 }}>
            <h2 className="ak-venue">
              {place.venueSlug ? (
                <Link href={`/venue/${place.venueSlug}`} className="ak-venue-link">
                  {heading}
                </Link>
              ) : (
                heading
              )}
            </h2>
            <p className="ak-court">
              <MapPin size={14} aria-hidden="true" />
              <span>{place.venueName ? place.courtName : "Lapangan pilihanmu"}</span>
            </p>
          </div>
          <span className={statusBadgeClass(b.status)}>{statusLabel(b.status)}</span>
        </div>

        <div className="ak-schedule">
          <span className="ak-schedule-item">
            <Calendar size={15} aria-hidden="true" />
            <span>{formatBookingDate(b.booking_date)}</span>
          </span>
          <span className="ak-schedule-item">
            <Clock size={15} aria-hidden="true" />
            <span>{formatTimeRange(b.start_time, b.end_time)}</span>
          </span>
        </div>

        <div className="ak-card-foot">
          <div className="ak-price-wrap">
            <span className="ak-price-label">Total bayar</span>
            <span className="ak-price">{formatPrice(b.final_price)}</span>
          </div>
          <Link href={`/bantuan?topik=booking_bayar&ref=${b.id}`} className="ak-btn-ghost">
            <span>Butuh bantuan</span>
          </Link>
          {canCancel && (
            <button
              type="button"
              className="ak-btn-cancel"
              onClick={() => setCancelTarget(b)}
            >
              <XCircle size={15} aria-hidden="true" />
              <span>Batalkan</span>
            </button>
          )}
        </div>
      </article>
    )
  }

  function renderPaymentCard(b: BookingRow) {
    const place = resolveBookingPlace(b)
    const heading = place.venueName || place.courtName
    const paidLabel = b.status === "completed" ? "Selesai" : "Lunas"

    return (
      <article key={b.id} className="ak-card">
        <div className="ak-pay-row">
          <div style={{ minWidth: 0 }}>
            <h2 className="ak-venue">{heading}</h2>
            <p className="ak-court">
              <MapPin size={14} aria-hidden="true" />
              <span>{place.venueName ? place.courtName : "Lapangan pilihanmu"}</span>
            </p>
            <div className="ak-pay-meta">
              <span className="ak-schedule-item">
                <Calendar size={14} aria-hidden="true" />
                <span>{formatBookingDate(b.booking_date)}</span>
              </span>
              <span className="ak-schedule-item">
                <Clock size={14} aria-hidden="true" />
                <span>{formatTimeRange(b.start_time, b.end_time)}</span>
              </span>
            </div>
          </div>
          <div className="ak-pay-right">
            <span className="ak-price">{formatPrice(b.final_price)}</span>
            <span className={statusBadgeClass(b.status)}>{paidLabel}</span>
          </div>
        </div>
      </article>
    )
  }

  function renderEmptyState(tab: TabKey) {
    if (tab === "upcoming") {
      return (
        <div className="ak-empty">
          <div className="ak-empty-icon" aria-hidden="true">
            <CalendarCheck size={28} />
          </div>
          <h2 className="ak-empty-title">Belum ada jadwal main</h2>
          <p className="ak-empty-copy">
            Pilih lapangan favoritmu, tentukan jam yang pas, dan kunci jadwal mainmu sekarang. Ajak teman satu tim.
          </p>
          <Link href="/venues" className="bk-btn bk-btn-primary">
            Cari lapangan
          </Link>
        </div>
      )
    }

    if (tab === "history") {
      return (
        <div className="ak-empty">
          <div className="ak-empty-icon" aria-hidden="true">
            <History size={28} />
          </div>
          <h2 className="ak-empty-title">Belum ada riwayat main</h2>
          <p className="ak-empty-copy">
            Semua jadwal yang sudah selesai atau dibatalkan akan tersimpan rapi di sini. Yuk mulai pertandingan pertamamu.
          </p>
          <Link href="/venues" className="bk-btn bk-btn-primary">
            Cari lapangan
          </Link>
        </div>
      )
    }

    return (
      <div className="ak-empty">
        <div className="ak-empty-icon" aria-hidden="true">
          <Receipt size={28} />
        </div>
        <h2 className="ak-empty-title">Belum ada catatan pembayaran</h2>
        <p className="ak-empty-copy">
          Setiap booking yang sudah lunas dan terkonfirmasi akan muncul otomatis di sini. Cari venue terdekat dan mulai main.
        </p>
        <Link href="/venues" className="bk-btn bk-btn-primary">
          Cari lapangan
        </Link>
      </div>
    )
  }

  const cancelPlace = cancelTarget ? resolveBookingPlace(cancelTarget) : null

  return (
    <div className="bk-home">
      <TopBar mobileOnly title="Booking Saya" />

      <div className="ak-page">
        <div className="bk-wrap">
          <div className="ak-shell">
            <header className="ak-header">
              <div>
                <p className="bk-kicker">Akun / Jadwal</p>
                <h1 className="ak-title">Booking Saya</h1>
                <p className="ak-sub">
                  Pantau jadwal main, riwayat pertandingan, dan catatan pembayaranmu di satu tempat.
                </p>
              </div>
            </header>

            <div className="ak-tabs" role="tablist" aria-label="Kategori booking">
              {tabs.map((tab) => {
                const selected = activeTab === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    id={`tab-${tab.key}`}
                    aria-selected={selected}
                    aria-controls={`panel-${tab.key}`}
                    className="ak-tab"
                    onClick={() => setActiveTab(tab.key)}
                  >
                    <span>{tab.label}</span>
                    {!loading && <span className="ak-tab-count">{tab.count}</span>}
                  </button>
                )
              })}
            </div>

            {loading ? (
              <div className="ak-loading" aria-busy="true" aria-live="polite">
                <p className="ak-loading-text">Memuat jadwal mainmu…</p>
                <div className="ak-skeleton" />
                <div className="ak-skeleton" />
              </div>
            ) : (
              <section
                id={`panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`tab-${activeTab}`}
              >
                {activeTab === "upcoming" &&
                  (grouped.upcoming.length > 0 ? (
                    <div className="ak-list">{grouped.upcoming.map(renderBookingCard)}</div>
                  ) : (
                    renderEmptyState("upcoming")
                  ))}

                {activeTab === "history" &&
                  (grouped.history.length > 0 ? (
                    <div className="ak-list">{grouped.history.map(renderBookingCard)}</div>
                  ) : (
                    renderEmptyState("history")
                  ))}

                {activeTab === "payments" &&
                  (grouped.payments.length > 0 ? (
                    <div className="ak-list">{grouped.payments.map(renderPaymentCard)}</div>
                  ) : (
                    renderEmptyState("payments")
                  ))}
              </section>
            )}
          </div>
        </div>
      </div>

      {cancelTarget && cancelPlace && (
        <div
          className="ak-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !cancelling) {
              setCancelTarget(null)
            }
          }}
        >
          <div
            className="ak-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-dialog-title"
            aria-describedby="cancel-dialog-desc"
          >
            <div className="ak-modal-head">
              <div className="ak-modal-icon" aria-hidden="true">
                <AlertTriangle size={22} />
              </div>
              <h2 id="cancel-dialog-title" className="ak-modal-title">
                Batalkan booking ini?
              </h2>
            </div>

            <p id="cancel-dialog-desc" className="ak-modal-desc">
              Jadwal yang dibatalkan tidak bisa dikembalikan, dan slot akan dibuka lagi untuk pemain lain.
            </p>

            <div className="ak-modal-summary">
              <strong>{cancelPlace.venueName || cancelPlace.courtName}</strong>
              {cancelPlace.venueName && <div>{cancelPlace.courtName}</div>}
              <div>
                {formatBookingDate(cancelTarget.booking_date)} ·{" "}
                {formatTimeRange(cancelTarget.start_time, cancelTarget.end_time)}
              </div>
            </div>

            <div className="ak-modal-actions">
              <button
                type="button"
                className="ak-modal-back"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
              >
                Kembali
              </button>
              <button
                type="button"
                className="ak-modal-confirm"
                disabled={cancelling}
                onClick={handleConfirmCancel}
              >
                {cancelling ? "Membatalkan…" : "Ya, batalkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
