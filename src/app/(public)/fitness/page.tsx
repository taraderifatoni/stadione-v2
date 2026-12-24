"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import {
  AlertCircle,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Dumbbell,
  MapPin,
  ScanLine,
  ShoppingBag,
  Sparkles,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { notifyMembershipActivated } from "@/lib/notification/triggers"
import { TopBar } from "@/components/shared/TopBar"
import {
  formatBillingLabel,
  formatBillingPeriod,
  formatPlanBenefits,
  formatPlanPrice,
  formatRupiahAmount,
  formatVisitPackageMeta,
  selectFitnessVenues,
} from "@/lib/fitness/format-plan"
import "../home.css"
import "../account.css"
import "./fitness.css"

type TabKey = "plans" | "card" | "checkins"

interface VenueRow {
  id: string
  name: string
  slug: string
  city?: string | null
  address?: string | null
  operating_hours?: { open?: string; close?: string } | null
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
}

interface VisitPackageRow {
  id: string
  venue_id: string
  name: string
  visit_count: number
  price: number | string
  validity_days: number
}

interface MemberRow {
  id: string
  user_id: string
  venue_id: string
  plan_id?: string | null
  start_date: string
  end_date: string
  status: string
  plans?: { name?: string | null; tier_level?: number | null } | null
}

interface CheckInRow {
  id: string
  checked_in_at?: string | null
  created_at?: string | null
  check_in_type?: string | null
}

function formatDateId(value: string | null | undefined): string {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

function formatDateTimeId(value: string | null | undefined): string {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatMemberCode(memberId: string): string {
  const compact = memberId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
  return `STD-${compact.slice(0, 8) || "MEMBER"}`
}

function computeExpiryIso(validityDays: number): string {
  return new Date(Date.now() + validityDays * 86400000).toISOString()
}

export default function FitnessPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  const [user, setUser] = useState<User | null>(null)
  const [venues, setVenues] = useState<VenueRow[]>([])
  const [selectedVenue, setSelectedVenue] = useState<VenueRow | null>(null)
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [packages, setPackages] = useState<VisitPackageRow[]>([])
  const [member, setMember] = useState<MemberRow | null>(null)
  const [checkins, setCheckins] = useState<CheckInRow[]>([])
  const [rewardPoints, setRewardPoints] = useState(0)
  const [tab, setTab] = useState<TabKey>("plans")
  const [loadingVenues, setLoadingVenues] = useState(true)
  const [loadedVenueId, setLoadedVenueId] = useState<string | null>(null)
  const [submittingId, setSubmittingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null)

  const loadingPlans = Boolean(selectedVenue) && loadedVenueId !== selectedVenue?.id

  const loadMemberStatus = useCallback(
    async (vid: string, uid: string) => {
      const { data: m } = await supabase
        .from("members")
        .select("*, plans:plan_id(name, tier_level)")
        .eq("user_id", uid)
        .eq("venue_id", vid)
        .eq("status", "active")
        .maybeSingle()

      const activeMember = (m as MemberRow | null) || null
      setMember(activeMember)

      if (activeMember) {
        const [{ data: ci }, { data: rp }] = await Promise.all([
          supabase
            .from("check_ins")
            .select("*")
            .eq("member_id", activeMember.id)
            .order("checked_in_at", { ascending: false })
            .limit(20),
          supabase.from("reward_points").select("points").eq("member_id", activeMember.id),
        ])
        setCheckins((ci as CheckInRow[] | null) || [])
        const totalPoints = ((rp as Array<{ points: number | string }> | null) || []).reduce(
          (sum, row) => sum + Number(row.points || 0),
          0
        )
        setRewardPoints(totalPoints)
      } else {
        setCheckins([])
        setRewardPoints(0)
      }
    },
    [supabase]
  )

  useEffect(() => {
    let active = true

    async function loadInitial() {
      try {
        const [{ data: authData }, { data: venueData }] = await Promise.all([
          supabase.auth.getUser(),
          supabase
            .from("venues")
            .select("id, name, slug, city, address, operating_hours, active_domains")
            .eq("status", "active")
            .limit(60),
        ])
        if (!active) return
        if (authData.user) setUser(authData.user)
        const list = selectFitnessVenues((venueData as VenueRow[] | null) || [])
        setVenues(list)
        if (list.length > 0) {
          setSelectedVenue((cur) => cur || list[0])
        }
      } catch {
        // biarkan daftar kosong bila permintaan gagal
      } finally {
        if (active) setLoadingVenues(false)
      }
    }

    void loadInitial()
    return () => {
      active = false
    }
  }, [supabase])

  useEffect(() => {
    if (!selectedVenue) return
    let active = true
    const venueId = selectedVenue.id

    async function loadVenueOfferings() {
      try {
        const [plansRes, packagesRes] = await Promise.all([
          supabase
            .from("membership_plans")
            .select("*")
            .eq("venue_id", venueId)
            .eq("is_active", true)
            .order("tier_level"),
          supabase
            .from("visit_packages")
            .select("*")
            .eq("venue_id", venueId)
            .eq("is_active", true)
            .order("visit_count"),
        ])
        if (!active) return
        setPlans((plansRes.data as PlanRow[] | null) || [])
        setPackages((packagesRes.data as VisitPackageRow[] | null) || [])
      } catch {
        if (!active) return
        setPlans([])
        setPackages([])
      } finally {
        if (active) setLoadedVenueId(venueId)
      }

      if (!active) return
      if (user) {
        await loadMemberStatus(venueId, user.id)
      } else {
        setMember(null)
        setCheckins([])
        setRewardPoints(0)
      }
    }

    void loadVenueOfferings()

    return () => {
      active = false
    }
  }, [selectedVenue, user, supabase, loadMemberStatus])

  async function registerMembership(planId: string) {
    if (!user) {
      router.push("/login?redirect=/fitness")
      return
    }
    if (!selectedVenue) return

    setSubmittingId(planId)
    setNotice(null)
    const plan = plans.find((p) => p.id === planId)
    if (!plan) {
      setSubmittingId(null)
      return
    }

    const endDate = new Date()
    if (plan.billing_cycle === "monthly") endDate.setMonth(endDate.getMonth() + 1)
    else if (plan.billing_cycle === "quarterly") endDate.setMonth(endDate.getMonth() + 3)
    else endDate.setFullYear(endDate.getFullYear() + 1)

    const { data: m, error } = await supabase
      .from("members")
      .insert({
        user_id: user.id,
        venue_id: selectedVenue.id,
        plan_id: planId,
        start_date: new Date().toISOString().split("T")[0],
        end_date: endDate.toISOString().split("T")[0],
        status: "active",
      })
      .select()
      .single()

    if (error) {
      setNotice({
        kind: "error",
        text: "Pendaftaran belum bisa diproses sekarang. Silakan coba lagi sebentar.",
      })
      setSubmittingId(null)
      return
    }

    try {
      const res = await fetch("/api/payment/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(plan.price),
          itemName: `Membership ${plan.name}`,
          userName: user.email,
          userEmail: user.email,
          referenceType: "membership",
          referenceId: m.id,
        }),
      })
      const payment = await res.json()
      if (payment.payment_url) window.open(payment.payment_url, "_blank")
    } catch {
      // Lanjutkan dengan status keanggotaan yang sudah dibuat
    }

    setNotice({
      kind: "success",
      text: "Pendaftaran berhasil! Lanjutkan ke halaman pembayaran untuk mengaktifkan paketmu.",
    })
    notifyMembershipActivated(user.id, plan.name)
    await loadMemberStatus(selectedVenue.id, user.id)
    setSubmittingId(null)
  }

  async function buyPackage(pkgId: string) {
    if (!user) {
      router.push("/login?redirect=/fitness")
      return
    }
    if (!selectedVenue) return

    setSubmittingId(pkgId)
    setNotice(null)
    const pkg = packages.find((p) => p.id === pkgId)
    if (!pkg) {
      setSubmittingId(null)
      return
    }

    let mid = member?.id
    if (!mid) {
      const endDate = new Date()
      endDate.setFullYear(endDate.getFullYear() + 1)
      const { data: m } = await supabase
        .from("members")
        .insert({
          user_id: user.id,
          venue_id: selectedVenue.id,
          start_date: new Date().toISOString().split("T")[0],
          end_date: endDate.toISOString().split("T")[0],
          status: "active",
        })
        .select()
        .single()
      mid = m?.id
    }

    if (!mid) {
      setNotice({
        kind: "error",
        text: "Pembelian paket kunjungan belum bisa diproses. Silakan coba lagi sebentar.",
      })
      setSubmittingId(null)
      return
    }

    await supabase.from("member_visit_packages").insert({
      member_id: mid,
      package_id: pkgId,
      remaining_visits: pkg.visit_count,
      expires_at: computeExpiryIso(pkg.validity_days),
    })

    setNotice({
      kind: "success",
      text: `Paket ${pkg.name} berhasil dibeli (${pkg.visit_count}x kunjungan).`,
    })
    await loadMemberStatus(selectedVenue.id, user.id)
    setSubmittingId(null)
  }

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "plans", label: "Paket", count: loadingPlans ? undefined : plans.length },
    { key: "card", label: "Kartu member" },
    { key: "checkins", label: "Check-in", count: checkins.length > 0 ? checkins.length : undefined },
  ]

  const featuredIndex = plans.length >= 3 ? 1 : -1

  return (
    <div className="bk-home">
      <TopBar mobileOnly title="Fitness & Membership" />

      <div className="fit-page">
        <div className="bk-wrap">
          <div className="fit-shell">
            <header className="fit-header">
              <div>
                <p className="bk-kicker">Stadione / Fitness</p>
                <h1 className="ak-title">Fitness &amp; Membership</h1>
                <p className="ak-sub">
                  Pilih gym terdekat, bandingkan paket latihan, dan aktifkan kartu member langsung dari ponselmu.
                </p>
              </div>
              <div className="fit-header-actions">
                <Link href="/fitness/plans" className="ak-btn-ghost">
                  <span>Bandingkan semua paket</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </header>

            {loadingVenues ? (
              <div className="ak-loading" aria-busy="true" aria-live="polite">
                <p className="ak-loading-text">Memuat daftar gym dan paket membership…</p>
                <div className="fit-skeleton-grid">
                  <div className="fit-skeleton-card" />
                  <div className="fit-skeleton-card" />
                  <div className="fit-skeleton-card" />
                </div>
              </div>
            ) : venues.length === 0 ? (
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
              <>
                {/* Pemilih gym */}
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
                          onClick={() => {
                            setSelectedVenue(v)
                            setNotice(null)
                          }}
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

                {/* Ringkasan gym terpilih */}
                {selectedVenue && (
                  <div className="fit-venue-strip">
                    <div style={{ minWidth: 0 }}>
                      <h2 className="fit-venue-strip-title">{selectedVenue.name}</h2>
                      <div className="fit-venue-strip-meta">
                        {(selectedVenue.address || selectedVenue.city) && (
                          <span className="fit-meta-item">
                            <MapPin size={14} aria-hidden="true" />
                            <span>{selectedVenue.address || selectedVenue.city}</span>
                          </span>
                        )}
                        {selectedVenue.operating_hours?.open && selectedVenue.operating_hours?.close && (
                          <span className="fit-meta-item">
                            <Clock size={14} aria-hidden="true" />
                            <span>
                              Buka {selectedVenue.operating_hours.open} – {selectedVenue.operating_hours.close}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                    {selectedVenue.slug && (
                      <Link href={`/venue/${selectedVenue.slug}`} className="ak-btn-ghost">
                        <span>Lihat venue</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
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

                {/* Navigasi tab */}
                <div className="ak-tabs" role="tablist" aria-label="Menu fitness dan membership">
                  {tabs.map((item) => {
                    const selected = tab === item.key
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="tab"
                        id={`fit-tab-${item.key}`}
                        aria-selected={selected}
                        aria-controls={`fit-panel-${item.key}`}
                        className="ak-tab"
                        onClick={() => setTab(item.key)}
                      >
                        <span>{item.label}</span>
                        {item.count !== undefined && (
                          <span className="ak-tab-count">{item.count}</span>
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Tab 1: Paket membership & kunjungan */}
                {tab === "plans" && (
                  <section
                    id="fit-panel-plans"
                    role="tabpanel"
                    aria-labelledby="fit-tab-plans"
                  >
                    {loadingPlans ? (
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
                          const isActivePlan = member?.plan_id === p.id
                          const isFeatured = isActivePlan || (!member && index === featuredIndex)
                          const benefits = formatPlanBenefits(p.benefits)
                          const displayBenefits =
                            benefits.length > 0
                              ? benefits
                              : ["Akses area gym sesuai jam operasional"]
                          const isJoining = submittingId === p.id

                          return (
                            <article
                              key={p.id}
                              className={`fit-plan-card${isFeatured ? " is-featured" : ""}`}
                            >
                              <div className="fit-plan-top">
                                <span className="fit-plan-cycle">
                                  <Crown size={13} aria-hidden="true" />
                                  <span>{formatBillingLabel(p.billing_cycle)}</span>
                                </span>
                                {isActivePlan ? (
                                  <span className="fit-plan-tag fit-plan-tag-active">
                                    Paket aktif
                                  </span>
                                ) : index === featuredIndex ? (
                                  <span className="fit-plan-tag">
                                    <Sparkles size={12} aria-hidden="true" />
                                    <span>Favorit</span>
                                  </span>
                                ) : null}
                              </div>

                              <div>
                                <h3 className="fit-plan-name">{p.name}</h3>
                                {selectedVenue && (
                                  <p className="fit-plan-venue">{selectedVenue.name}</p>
                                )}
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
                                {isActivePlan ? (
                                  <div className="fit-active-pill">
                                    <CheckCircle2 size={17} aria-hidden="true" />
                                    <span>Sedang aktif</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="bk-btn bk-btn-primary"
                                    disabled={submittingId !== null}
                                    onClick={() => void registerMembership(p.id)}
                                  >
                                    <span>{isJoining ? "Memproses…" : "Gabung sekarang"}</span>
                                    {!isJoining && <ArrowRight size={16} aria-hidden="true" />}
                                  </button>
                                )}
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    )}

                    {/* Paket kunjungan fleksibel */}
                    {!loadingPlans && packages.length > 0 && (
                      <div className="fit-subsection">
                        <h2 className="fit-subhead">Paket kunjungan</h2>
                        <p className="fit-subcopy">
                          Lebih fleksibel tanpa langganan bulanan — pakai kuota kunjungan kapan pun sempat latihan.
                        </p>
                        <div className="fit-visit-grid">
                          {packages.map((pkg) => {
                            const isBuying = submittingId === pkg.id
                            return (
                              <article key={pkg.id} className="fit-visit-card">
                                <div>
                                  <h3 className="fit-visit-name">{pkg.name}</h3>
                                  <p className="fit-visit-meta">
                                    {formatVisitPackageMeta(pkg.visit_count, pkg.validity_days)}
                                  </p>
                                </div>
                                <div className="fit-visit-right">
                                  <span className="fit-visit-price">
                                    {formatRupiahAmount(pkg.price)}
                                  </span>
                                  <button
                                    type="button"
                                    className="fit-visit-btn"
                                    disabled={submittingId !== null}
                                    onClick={() => void buyPackage(pkg.id)}
                                  >
                                    <ShoppingBag size={14} aria-hidden="true" />
                                    <span>{isBuying ? "Memproses…" : "Beli paket"}</span>
                                  </button>
                                </div>
                              </article>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Cara bergabung */}
                    <div className="fit-subsection">
                      <h2 className="fit-subhead">Cara bergabung</h2>
                      <p className="fit-subcopy">
                        Tiga langkah singkat untuk mulai latihan rutin di gym pilihanmu.
                      </p>
                      <ol className="bk-steps">
                        <li>
                          <b>01</b>
                          <h3 className="bk-h3">Pilih gym</h3>
                          <p>Tentukan lokasi gym yang paling dekat dengan jadwal harianmu.</p>
                        </li>
                        <li>
                          <b>02</b>
                          <h3 className="bk-h3">Pilih paket</h3>
                          <p>Sesuaikan durasi membership atau paket kunjungan dengan target latihanmu.</p>
                        </li>
                        <li>
                          <b>03</b>
                          <h3 className="bk-h3">Langsung latihan</h3>
                          <p>Selesaikan pembayaran praktis dan tunjukkan kartu member digital saat check-in.</p>
                        </li>
                      </ol>
                    </div>
                  </section>
                )}

                {/* Tab 2: Kartu member */}
                {tab === "card" && (
                  <section
                    id="fit-panel-card"
                    role="tabpanel"
                    aria-labelledby="fit-tab-card"
                  >
                    {member ? (
                      <div className="fit-member-grid">
                        <article className="fit-pass">
                          <div className="fit-pass-top">
                            <div>
                              <span className="fit-pass-kicker">Kartu Member Stadione</span>
                              <h2 className="fit-pass-plan">
                                {member.plans?.name || "Member Aktif"}
                              </h2>
                              <p className="fit-pass-venue">
                                {selectedVenue?.name || "Gym pilihanmu"}
                              </p>
                            </div>
                            <span className="fit-pass-badge">
                              <CheckCircle2 size={14} aria-hidden="true" />
                              <span>Aktif</span>
                            </span>
                          </div>

                          <div className="fit-pass-stats">
                            <div>
                              <span className="fit-pass-stat-label">Kode member</span>
                              <span className="fit-pass-stat-val">
                                {formatMemberCode(member.id)}
                              </span>
                            </div>
                            <div>
                              <span className="fit-pass-stat-label">Berlaku hingga</span>
                              <span className="fit-pass-stat-val">
                                {formatDateId(member.end_date)}
                              </span>
                            </div>
                            <div>
                              <span className="fit-pass-stat-label">Total check-in</span>
                              <span className="fit-pass-stat-val">{checkins.length}x</span>
                            </div>
                          </div>
                        </article>

                        <article className="fit-points-card">
                          <div className="fit-meta-item" style={{ fontWeight: 700, fontSize: 13.5, color: "var(--muted-ink)" }}>
                            <Award size={16} aria-hidden="true" />
                            <span>Poin latihanmu</span>
                          </div>
                          <div className="fit-points-val">
                            {rewardPoints.toLocaleString("id-ID")}
                          </div>
                          <p style={{ margin: 0, fontSize: 14, color: "var(--muted-ink)" }}>
                            Kumpulkan poin dari setiap aktivitas booking, membership, dan check-in gym.
                          </p>
                          <ul className="fit-points-list">
                            <li className="fit-points-row">
                              <span>Booking lapangan</span>
                              <strong>+10 poin</strong>
                            </li>
                            <li className="fit-points-row">
                              <span>Check-in gym</span>
                              <strong>+5 poin</strong>
                            </li>
                            <li className="fit-points-row">
                              <span>Daftar membership</span>
                              <strong>+50 poin</strong>
                            </li>
                          </ul>
                        </article>
                      </div>
                    ) : (
                      <div className="ak-empty">
                        <div className="ak-empty-icon" aria-hidden="true">
                          <CreditCard size={28} />
                        </div>
                        <h2 className="ak-empty-title">Kartu member digitalmu siap aktif</h2>
                        <p className="ak-empty-copy">
                          Gabung paket membership untuk akses latihan tanpa ribet, pantau masa aktif langsung di ponsel, dan kumpulkan poin di tiap kunjungan.
                        </p>
                        <div className="fit-empty-actions">
                          <button
                            type="button"
                            className="bk-btn bk-btn-primary"
                            onClick={() => setTab("plans")}
                          >
                            Pilih paket membership
                          </button>
                          {!user && (
                            <Link href="/login?redirect=/fitness" className="ak-btn-ghost">
                              Sudah jadi member? Masuk
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* Tab 3: Check-in */}
                {tab === "checkins" && (
                  <section
                    id="fit-panel-checkins"
                    role="tabpanel"
                    aria-labelledby="fit-tab-checkins"
                  >
                    {member && checkins.length > 0 ? (
                      <>
                        <div className="fit-checkin-summary">
                          <div>
                            <h2 className="ak-venue">Riwayat check-in</h2>
                            <p className="ak-court" style={{ marginTop: 4 }}>
                              Tercatat otomatis setiap kali kamu latihan di {selectedVenue?.name}.
                            </p>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <div className="fit-checkin-total">{checkins.length}x</div>
                            <span style={{ fontSize: 12.5, color: "var(--muted-ink)", fontWeight: 600 }}>
                              Kunjungan
                            </span>
                          </div>
                        </div>

                        <div className="ak-list">
                          {checkins.map((item) => (
                            <article key={item.id} className="fit-checkin-row">
                              <div className="fit-checkin-left">
                                <span className="fit-checkin-icon" aria-hidden="true">
                                  <CheckCircle2 size={18} />
                                </span>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: 15, color: "var(--ink)" }}>
                                    {selectedVenue?.name || "Check-in Gym"}
                                  </div>
                                  <div style={{ fontSize: 13.5, color: "var(--muted-ink)" }}>
                                    {formatDateTimeId(item.checked_in_at || item.created_at)}
                                  </div>
                                </div>
                              </div>
                              <span className="ak-badge ak-badge-confirmed">
                                {item.check_in_type === "visit_package" ? "Kunjungan" : "Membership"}
                              </span>
                            </article>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="ak-empty">
                        <div className="ak-empty-icon" aria-hidden="true">
                          <ScanLine size={28} />
                        </div>
                        <h2 className="ak-empty-title">
                          {member ? "Siap untuk latihan pertamamu" : "Catat setiap sesi latihanmu"}
                        </h2>
                        <p className="ak-empty-copy">
                          {member
                            ? "Tunjukkan kartu member digitalmu di meja resepsionis saat tiba di gym. Setiap check-in tercatat rapi dan menambah poin latihan."
                            : "Aktifkan paket membership agar check-in di gym makin cepat, progres kunjungan tersimpan otomatis, dan poin hadiah terus bertambah."}
                        </p>
                        <div className="fit-empty-actions">
                          <button
                            type="button"
                            className="bk-btn bk-btn-primary"
                            onClick={() => setTab(member ? "card" : "plans")}
                          >
                            {member ? "Buka kartu member" : "Lihat paket membership"}
                          </button>
                          {!user && (
                            <Link href="/login?redirect=/fitness" className="ak-btn-ghost">
                              Masuk ke akun
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
