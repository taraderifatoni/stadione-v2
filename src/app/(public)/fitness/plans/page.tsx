"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  Crown,
  Dumbbell,
  Sparkles,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { TopBar } from "@/components/shared/TopBar"
import { S } from "@/lib/design"
import {
  formatBillingLabel,
  formatBillingPeriod,
  formatPlanBenefits,
  formatPlanPrice,
  formatRupiahAmount,
  selectFitnessVenues,
} from "@/lib/fitness/format-plan"
import "../../home.css"
import "../../account.css"
import "../fitness.css"

interface VenueRow {
  id: string
  name: string
  slug: string
  city?: string | null
  active_domains?: unknown
}

interface PlanRow {
  id: string
  venue_id: string
  name: string
  tier_level?: number | null
  price: number | string
  billing_cycle?: string | null
  benefits?: unknown
  venues?: { name?: string | null; slug?: string | null } | null
}

function FitnessPlansContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get("id")
  const supabase = useMemo(() => createClient(), [])

  const [user, setUser] = useState<User | null>(null)
  const [venues, setVenues] = useState<VenueRow[]>([])
  const [selectedVenue, setSelectedVenue] = useState<VenueRow | null>(null)
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [venuesLoaded, setVenuesLoaded] = useState(false)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [submittingId, setSubmittingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null)

  const targetKey = planId
    ? `plan:${planId}`
    : selectedVenue
      ? `venue:${selectedVenue.id}`
      : venuesLoaded
        ? "empty"
        : null
  const loading = !targetKey || (targetKey !== "empty" && loadedKey !== targetKey)

  useEffect(() => {
    let active = true

    async function loadInitial() {
      try {
        const [{ data: authData }, { data: venueData }] = await Promise.all([
          supabase.auth.getUser(),
          supabase
            .from("venues")
            .select("id, name, slug, city, active_domains")
            .eq("status", "active")
            .limit(60),
        ])
        if (!active) return
        setUser(authData.user || null)
        const list = selectFitnessVenues((venueData as VenueRow[] | null) || [])
        setVenues(list)
        if (!planId && list.length > 0) {
          setSelectedVenue((cur) => cur || list[0])
        }
      } catch {
        if (active) setUser(null)
      } finally {
        if (active) setVenuesLoaded(true)
      }
    }

    void loadInitial()
    return () => {
      active = false
    }
  }, [supabase, planId])

  useEffect(() => {
    let active = true

    async function loadPlans() {
      if (planId) {
        try {
          const { data } = await supabase
            .from("membership_plans")
            .select("*, venues(name, slug)")
            .eq("id", planId)
            .maybeSingle()
          if (!active) return
          const single = data as PlanRow | null
          setPlans(single ? [single] : [])
        } catch {
          if (active) setPlans([])
        } finally {
          if (active) setLoadedKey(`plan:${planId}`)
        }
        return
      }

      if (!selectedVenue) return
      const venueId = selectedVenue.id
      try {
        const { data } = await supabase
          .from("membership_plans")
          .select("*, venues(name, slug)")
          .eq("venue_id", venueId)
          .eq("is_active", true)
          .order("tier_level")
          .limit(12)
        if (!active) return
        setPlans((data as PlanRow[] | null) || [])
      } catch {
        if (active) setPlans([])
      } finally {
        if (active) setLoadedKey(`venue:${venueId}`)
      }
    }

    void loadPlans()

    return () => {
      active = false
    }
  }, [planId, selectedVenue, supabase])

  async function register(plan: PlanRow) {
    if (!user) {
      router.push("/login?redirect=/fitness")
      return
    }

    setSubmittingId(plan.id)
    setNotice(null)
    // Server creates a PENDING membership + DOKU payment; it is active only after payment is confirmed.
    try {
      const res = await fetch("/api/membership/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.payment_url) {
        setNotice({
          kind: "error",
          text: data.error || "Pendaftaran belum bisa diproses sekarang. Silakan coba lagi sebentar.",
        })
        setSubmittingId(null)
        return
      }
      setNotice({ kind: "success", text: "Mengalihkan ke pembayaran untuk mengaktifkan paketmu…" })
      window.location.assign(data.payment_url)
    } catch {
      setNotice({
        kind: "error",
        text: "Pendaftaran belum bisa diproses sekarang. Silakan coba lagi sebentar.",
      })
      setSubmittingId(null)
    }
  }

  const featuredIndex = plans.length >= 3 ? 1 : -1

  return (
    <div className="bk-home">
      <TopBar
        mobileOnly
        title="Paket Membership"
        left={
          <button
            type="button"
            aria-label="Kembali"
            onClick={() => router.back()}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            <ChevronLeft size={22} color={S.text} />
          </button>
        }
      />

      <div className="fit-page">
        <div className="bk-wrap">
          <div className="fit-shell">
            <header className="fit-header">
              <div>
                <p className="bk-kicker">Fitness / Paket</p>
                <h1 className="ak-title">Paket Membership</h1>
                <p className="ak-sub">
                  Bandingkan manfaat dan harga tiap paket membership, lalu langsung gabung dalam hitungan detik.
                </p>
              </div>
              <div className="fit-header-actions">
                <Link href="/fitness" className="ak-btn-ghost">
                  <span>Kembali ke Fitness</span>
                </Link>
              </div>
            </header>

            {!planId && venues.length > 0 && (
              <div className="fit-venues-wrap">
                <span className="fit-section-label">Pilih gym tersedia</span>
                <div className="fit-venues" role="group" aria-label="Daftar gym tersedia">
                  {venues.map((v) => {
                    const selected = selectedVenue?.id === v.id
                    return (
                      <button
                        key={v.id}
                        type="button"
                        className="fit-venue-pill"
                        aria-pressed={selected}
                        onClick={() => setSelectedVenue(v)}
                      >
                        <span className="fit-venue-pill-icon" aria-hidden="true">
                          <Dumbbell size={17} />
                        </span>
                        <span className="fit-venue-pill-text">
                          <span className="fit-venue-pill-name">{v.name}</span>
                          {v.city && <span className="fit-venue-pill-city">{v.city}</span>}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className={`fit-alert ${notice.kind === "success" ? "fit-alert-success" : "fit-alert-error"}`}
              >
                {notice.kind === "success" ? (
                  <CheckCircle2 size={18} aria-hidden="true" />
                ) : (
                  <AlertCircle size={18} aria-hidden="true" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            {loading ? (
              <div className="ak-loading" aria-busy="true" aria-live="polite">
                <p className="ak-loading-text">Memuat paket membership…</p>
                <div className="fit-skeleton-grid">
                  <div className="fit-skeleton-card" />
                  <div className="fit-skeleton-card" />
                  <div className="fit-skeleton-card" />
                </div>
              </div>
            ) : plans.length === 0 ? (
              <div className="ak-empty">
                <div className="ak-empty-icon" aria-hidden="true">
                  <Dumbbell size={28} />
                </div>
                <h2 className="ak-empty-title">Paket membership segera hadir</h2>
                <p className="ak-empty-copy">
                  Paket membership segera hadir. Pengelola sedang menyiapkannya.
                </p>
                <Link href="/venues" className="bk-btn bk-btn-primary">
                  Lihat venue lain
                </Link>
              </div>
            ) : (
              <div className="fit-plan-grid">
                {plans.map((p, index) => {
                  const benefits = formatPlanBenefits(p.benefits)
                  const displayBenefits =
                    benefits.length > 0
                      ? benefits
                      : ["Akses area gym sesuai jam operasional"]
                  const isJoining = submittingId === p.id
                  const venueLabel = p.venues?.name || selectedVenue?.name

                  return (
                    <article
                      key={p.id}
                      className={`fit-plan-card${index === featuredIndex ? " is-featured" : ""}`}
                    >
                      <div className="fit-plan-top">
                        <span className="fit-plan-cycle">
                          <Crown size={13} aria-hidden="true" />
                          <span>{formatBillingLabel(p.billing_cycle)}</span>
                        </span>
                        {index === featuredIndex && (
                          <span className="fit-plan-tag">
                            <Sparkles size={12} aria-hidden="true" />
                            <span>Favorit</span>
                          </span>
                        )}
                      </div>

                      <div>
                        <h2 className="fit-plan-name">{p.name}</h2>
                        {venueLabel && <p className="fit-plan-venue">{venueLabel}</p>}
                      </div>

                      <div
                        className="fit-plan-price"
                        aria-label={formatPlanPrice(p.price, p.billing_cycle)}
                      >
                        <strong>{formatRupiahAmount(p.price)}</strong>
                        <span> / {formatBillingPeriod(p.billing_cycle)}</span>
                      </div>

                      <ul className="fit-benefits">
                        {displayBenefits.map((benefit, idx) => (
                          <li key={idx} className="fit-benefit-item">
                            <span className="fit-benefit-check" aria-hidden="true">
                              <Check size={13} strokeWidth={2.8} />
                            </span>
                            <span>{benefit}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="fit-plan-foot">
                        <button
                          type="button"
                          className="bk-btn bk-btn-primary"
                          disabled={submittingId !== null}
                          onClick={() => void register(p)}
                        >
                          <span>{isJoining ? "Memproses…" : "Gabung sekarang"}</span>
                          {!isJoining && <ArrowRight size={16} aria-hidden="true" />}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function FitnessPlansFallback() {
  return (
    <div className="bk-home">
      <div className="fit-page">
        <div className="bk-wrap">
          <div className="fit-shell">
            <div className="ak-loading" aria-busy="true" aria-live="polite">
              <p className="ak-loading-text">Memuat paket membership…</p>
              <div className="fit-skeleton-grid">
                <div className="fit-skeleton-card" />
                <div className="fit-skeleton-card" />
                <div className="fit-skeleton-card" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function FitnessPlanPage() {
  return (
    <Suspense fallback={<FitnessPlansFallback />}>
      <FitnessPlansContent />
    </Suspense>
  )
}
