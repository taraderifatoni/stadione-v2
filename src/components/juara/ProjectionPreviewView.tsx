"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  CalendarRange,
  CheckCircle2,
  FileJson,
  Info,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react"
import {
  W08_MAX_HORIZON_UI,
  buildPreviewRequestPayload,
  computeAsOfMonthEnd,
  createSamplePreset,
  deriveHorizonMonths,
  describeErrorCode,
  describeExclusionReason,
  describeScrUnavailableReason,
  describeScrZone,
  formatBpsPercent,
  formatIdrMoney,
  isCalendarMonthEnd,
  isFullProjectionResponse,
  type ProjectionPreviewApiError,
  type ProjectionPreviewApiSuccess,
  type SamplePresetId,
} from "./projection-helpers"
import { juaraLabel } from "@/lib/juara/labels"

export interface ProjectionPreviewViewProps {
  /** Optional preloaded response (used by tests or preview harnesses). */
  initialResponse?: ProjectionPreviewApiSuccess | null
  /** Optional preloaded error (used by tests or preview harnesses). */
  initialError?: ProjectionPreviewApiError | null
  /** Optional custom submitter; defaults to POST /api/juara/v1/projection/preview. */
  submitPreview?: (payload: Record<string, unknown>) => Promise<{
    status: number
    body: ProjectionPreviewApiSuccess | ProjectionPreviewApiError
  }>
  /** Skip initial /api/juara/v1/clubs/me lookup (useful in isolated tests). */
  skipClubLookup?: boolean
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
]

const START_PERIOD_OPTIONS = (() => {
  const opts: { value: string; label: string }[] = []
  for (let year = 2025; year <= 2028; year++) {
    for (let month = 1; month <= 12; month++) {
      const value = `${year}-${String(month).padStart(2, "0")}`
      opts.push({ value, label: `${MONTH_NAMES[month - 1]} ${year}` })
    }
  }
  return opts
})()

const HORIZON_OPTIONS = [1, 2, 3, 4, 5, 6, 9, 12, 18, 24, 36]

const OPENING_CASH_OPTIONS = [
  { value: "500000000", label: "Rp 500 Juta" },
  { value: "1000000000", label: "Rp 1 Miliar" },
  { value: "1200000000", label: "Rp 1,2 Miliar" },
  { value: "1500000000", label: "Rp 1,5 Miliar" },
  { value: "2500000000", label: "Rp 2,5 Miliar" },
  { value: "5000000000", label: "Rp 5 Miliar" },
  { value: "10000000000", label: "Rp 10 Miliar" },
  { value: "25000000000", label: "Rp 25 Miliar" },
]

async function defaultSubmitPreview(payload: Record<string, unknown>): Promise<{
  status: number
  body: ProjectionPreviewApiSuccess | ProjectionPreviewApiError
}> {
  const res = await fetch("/api/juara/v1/projection/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  })
  const body = (await res.json()) as ProjectionPreviewApiSuccess | ProjectionPreviewApiError
  return { status: res.status, body }
}

export default function ProjectionPreviewView({
  initialResponse = null,
  initialError = null,
  submitPreview = defaultSubmitPreview,
  skipClubLookup = false,
}: ProjectionPreviewViewProps) {
  const initialPreset = useMemo(() => createSamplePreset("healthy", null), [])

  const [clubId, setClubId] = useState<string | null>(null)
  const [clubName, setClubName] = useState<string | null>(null)
  const [startPeriod, setStartPeriod] = useState(initialPreset.startPeriod)
  const [horizonMonths, setHorizonMonths] = useState(String(initialPreset.horizonMonths))
  const [asOfDate, setAsOfDate] = useState(initialPreset.asOfDate)
  const [openingCashRupiah, setOpeningCashRupiah] = useState(initialPreset.openingCashRupiah)
  const [rawJson, setRawJson] = useState(() => JSON.stringify(initialPreset.payload, null, 2))
  const [loading, setLoading] = useState(false)
  const [response, setResponse] = useState<ProjectionPreviewApiSuccess | null>(initialResponse)
  const [apiError, setApiError] = useState<ProjectionPreviewApiError | null>(initialError)
  const [staleNotice, setStaleNotice] = useState(false)

  useEffect(() => {
    if (skipClubLookup) return
    let active = true
    fetch("/api/juara/v1/clubs/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.membership?.clubId) return
        const resolvedClubId = String(data.membership.clubId)
        setClubId(resolvedClubId)
        setClubName(typeof data.membership.clubName === "string" ? data.membership.clubName : null)
        const aligned = createSamplePreset("healthy", resolvedClubId)
        setRawJson(JSON.stringify(aligned.payload, null, 2))
      })
      .catch(() => {
        // Non-fatal: server preview route remains authoritative for club scope.
      })
    return () => {
      active = false
    }
  }, [skipClubLookup])

  const markStale = useCallback(() => {
    setStaleNotice((prev) => prev || Boolean(response || apiError))
  }, [response, apiError])

  const handleStartPeriodChange = useCallback(
    (nextStart: string) => {
      setStartPeriod(nextStart)
      const parsedHorizon = Number(horizonMonths)
      if (Number.isInteger(parsedHorizon) && parsedHorizon >= 1 && parsedHorizon <= W08_MAX_HORIZON_UI) {
        const computed = computeAsOfMonthEnd(nextStart, parsedHorizon)
        if (computed) setAsOfDate(computed)
      }
      markStale()
    },
    [horizonMonths, markStale]
  )

  const handleHorizonChange = useCallback(
    (nextHorizon: string) => {
      setHorizonMonths(nextHorizon)
      const parsed = Number(nextHorizon)
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= W08_MAX_HORIZON_UI) {
        const computed = computeAsOfMonthEnd(startPeriod, parsed)
        if (computed) setAsOfDate(computed)
      }
      markStale()
    },
    [startPeriod, markStale]
  )

  const applyPreset = useCallback(
    (presetId: SamplePresetId) => {
      const preset = createSamplePreset(presetId, clubId)
      setStartPeriod(preset.startPeriod)
      setHorizonMonths(String(preset.horizonMonths))
      setAsOfDate(preset.asOfDate)
      setOpeningCashRupiah(preset.openingCashRupiah)
      setRawJson(JSON.stringify(preset.payload, null, 2))
      setResponse(null)
      setApiError(null)
      setStaleNotice(false)
    },
    [clubId]
  )

  const clearInput = useCallback(() => {
    setRawJson("")
    setResponse(null)
    setApiError(null)
    setStaleNotice(false)
  }, [])

  const runPreview = useCallback(async () => {
    setLoading(true)
    setApiError(null)
    setResponse(null)
    setStaleNotice(false)

    const built = buildPreviewRequestPayload({
      rawJson,
      startPeriod,
      asOfDate,
      openingCashRupiah,
      clubId,
    })

    if (!built.ok) {
      setApiError({
        ok: false,
        code: built.code,
        error: built.error,
      })
      setLoading(false)
      return
    }

    try {
      const { status, body } = await submitPreview(built.payload)
      if (status >= 200 && status < 300 && body.ok) {
        setResponse(body)
      } else if (!body.ok) {
        setApiError(body)
      } else {
        setApiError({
          ok: false,
          code: "INVALID_ENVELOPE",
          error: "Respons simulasi belum dapat diproses. Silakan coba lagi.",
        })
      }
    } catch {
      setApiError({
        ok: false,
        code: "NETWORK_ERROR",
        error: "Tidak dapat terhubung ke layanan proyeksi.",
      })
    } finally {
      setLoading(false)
    }
  }, [rawJson, startPeriod, asOfDate, openingCashRupiah, clubId, submitPreview])

  const monthEndValid = isCalendarMonthEnd(asOfDate)
  const derivedHorizon = deriveHorizonMonths(startPeriod, asOfDate)
  const errorMeta = apiError ? describeErrorCode(apiError.code) : null

  const hasCustomStart = !START_PERIOD_OPTIONS.some((o) => o.value === startPeriod)
  const horizonNum = Number(horizonMonths)
  const horizonList =
    Number.isInteger(horizonNum) && horizonNum >= 1 && !HORIZON_OPTIONS.includes(horizonNum)
      ? [...HORIZON_OPTIONS, horizonNum].sort((a, b) => a - b)
      : HORIZON_OPTIONS
  const hasCustomCash = !OPENING_CASH_OPTIONS.some((o) => o.value === openingCashRupiah)

  return (
    <div className="ju-proj">
      {/* BRANDING BANNER: monochrome Ink/Graphite + single Crimson accent */}
      <section className="ju-proj-hero" aria-labelledby="proj-hero-title">
        <div className="ju-proj-hero-copy">
          <p className="ju-proj-kicker">STADIONE JUARA · PROYEKSI BULANAN</p>
          <h2 id="proj-hero-title" className="ju-proj-title">
            Simulasi Arus Kas &amp; Biaya Skuad
          </h2>
          <p className="ju-proj-subtitle">
            Lihat gambaran arus kas bulanan, pendapatan, beban, dan rasio biaya skuad klub
            {clubName ? ` (${clubName})` : ""} sebelum mengambil keputusan. Mode simulasi ini tidak
            mengubah data tersimpan klub.
          </p>
        </div>
        <div className="ju-proj-hero-actions">
          <span className="ju-proj-hero-tag">
            <ShieldCheck size={18} aria-hidden="true" />
            MODE SIMULASI AMAN
          </span>
          <button
            type="button"
            className="ju-proj-btn ju-proj-btn-on-dark"
            onClick={() => void runPreview()}
            disabled={loading}
          >
            <Play size={18} aria-hidden="true" />
            {loading ? "Menghitung..." : "Jalankan Simulasi"}
          </button>
        </div>
      </section>

      {/* INPUT & PARAMETERS PANEL */}
      <section className="ju-proj-panel" data-accent="maroon" aria-labelledby="proj-input-heading">
        <div className="ju-proj-section-head">
          <h3 id="proj-input-heading" className="ju-proj-heading">
            <span className="ju-proj-heading-icon" data-tone="maroon" aria-hidden="true">
              <FileJson size={20} />
            </span>
            Parameter &amp; Data Keuangan
          </h3>
          <span
            className="ju-proj-horizon-pill"
            data-tone={monthEndValid && derivedHorizon !== null ? "info" : "warning"}
          >
            <CalendarRange size={18} aria-hidden="true" />
            {monthEndValid && derivedHorizon !== null
              ? `${startPeriod} s.d. ${asOfDate.slice(0, 7)} (${derivedHorizon} bulan)`
              : "Periksa periode simulasi"}
          </span>
        </div>

        <form
          className="ju-proj-form"
          onSubmit={(event) => {
            event.preventDefault()
            void runPreview()
          }}
        >
          <div className="ju-proj-controls-grid">
            <div className="ju-proj-field">
              <label htmlFor="proj-start-period" className="ju-proj-label">
                Bulan Mulai
              </label>
              <select
                id="proj-start-period"
                name="startPeriod"
                className="ju-proj-input"
                value={startPeriod}
                onChange={(e) => handleStartPeriodChange(e.target.value)}
                disabled={loading}
              >
                {hasCustomStart && <option value={startPeriod}>{startPeriod}</option>}
                {START_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="ju-proj-hint">Bulan awal simulasi proyeksi.</p>
            </div>

            <div className="ju-proj-field">
              <label htmlFor="proj-horizon-months" className="ju-proj-label">
                Lama Simulasi
              </label>
              <select
                id="proj-horizon-months"
                name="horizonMonths"
                className="ju-proj-input"
                value={horizonMonths}
                onChange={(e) => handleHorizonChange(e.target.value)}
                disabled={loading}
              >
                {horizonList.map((m) => (
                  <option key={m} value={String(m)}>
                    {m} bulan
                  </option>
                ))}
              </select>
              <p className="ju-proj-hint">Tanggal akhir bulan dihitung otomatis.</p>
            </div>

            <div className="ju-proj-field">
              <label htmlFor="proj-as-of-date" className="ju-proj-label">
                Tanggal Akhir Periode
              </label>
              <input
                id="proj-as-of-date"
                name="asOfDate"
                type="text"
                className="ju-proj-input"
                value={asOfDate}
                readOnly
                aria-readonly="true"
                disabled={loading}
              />
              <p className="ju-proj-hint">Otomatis mengikuti akhir bulan.</p>
            </div>

            <div className="ju-proj-field">
              <label htmlFor="proj-opening-cash" className="ju-proj-label">
                Kas Awal Klub
              </label>
              <select
                id="proj-opening-cash"
                name="openingCashRupiah"
                className="ju-proj-input"
                value={openingCashRupiah}
                onChange={(e) => {
                  setOpeningCashRupiah(e.target.value)
                  markStale()
                }}
                disabled={loading}
              >
                {hasCustomCash && (
                  <option value={openingCashRupiah}>Rp {Number(openingCashRupiah || 0).toLocaleString("id-ID")}</option>
                )}
                {OPENING_CASH_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="ju-proj-hint">Dipakai untuk daftar transaksi langsung.</p>
            </div>
          </div>

          <div className="ju-proj-preset-bar" role="group" aria-label="Pilih skenario contoh">
            <span className="ju-proj-preset-label">Pilih skenario contoh:</span>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-success"
              onClick={() => applyPreset("healthy")}
              disabled={loading}
            >
              Skenario Sehat (SCR Aman)
            </button>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-warning"
              onClick={() => applyPreset("unavailable")}
              disabled={loading}
            >
              Skenario Tanpa Pendapatan
            </button>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-danger"
              onClick={() => applyPreset("supersedes")}
              disabled={loading}
            >
              Skenario Data Revisi
            </button>
          </div>

          <div className="ju-proj-field">
            <label htmlFor="proj-events-json" className="ju-proj-label">
              Rincian Transaksi Keuangan (Format JSON)
            </label>
            <textarea
              id="proj-events-json"
              name="eventsJson"
              className="ju-proj-textarea"
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value)
                markStale()
              }}
              aria-describedby="proj-json-hint"
              spellCheck={false}
              disabled={loading}
            />
            <p id="proj-json-hint" className="ju-proj-hint">
              Pilih salah satu skenario contoh di atas atau tempel data transaksi keuangan klub
              Anda (maksimal 1 MB). Pilihan bulan mulai dan lama simulasi di atas akan diterapkan
              otomatis.
            </p>
          </div>

          <div className="ju-proj-actions">
            <button type="submit" className="ju-proj-btn ju-proj-btn-primary" disabled={loading}>
              <Calculator size={18} aria-hidden="true" />
              {loading ? "Menghitung Simulasi..." : "Hitung Simulasi Proyeksi"}
            </button>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-maroon-outline"
              onClick={clearInput}
              disabled={loading}
            >
              <RotateCcw size={18} aria-hidden="true" />
              Bersihkan Data
            </button>
          </div>
        </form>
      </section>

      {/* STALE INPUT NOTICE */}
      {staleNotice && (
        <div className="ju-proj-alert" data-tone="info" role="status">
          <p className="ju-proj-alert-title">
            <Info size={20} aria-hidden="true" />
            Pilihan telah diperbarui
          </p>
          <p className="ju-proj-muted">
            Hasil di bawah berasal dari simulasi sebelumnya. Klik Hitung Simulasi Proyeksi untuk
            memperbarui angka.
          </p>
        </div>
      )}

      {/* EXPLICIT ERROR ALERT */}
      {apiError && errorMeta && (
        <section className="ju-proj-alert" data-tone={errorMeta.tone} role="alert">
          <h3 className="ju-proj-alert-title">
            <ShieldAlert size={22} aria-hidden="true" />
            <span>{errorMeta.title}</span>
          </h3>
          <p style={{ margin: 0 }}>{apiError.error}</p>
          <p style={{ margin: 0 }}>{errorMeta.guidance}</p>
          {Array.isArray(apiError.issues) && apiError.issues.length > 0 && (
            <ul className="ju-proj-issue-list">
              {apiError.issues.map((item, idx) => (
                <li key={`${item.code}-${item.path}-${idx}`}>
                  <strong>{item.path}</strong>: {item.message}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* FULL ROLE PROJECTION RESULT */}
      {response && isFullProjectionResponse(response) && (
        <FullProjectionResultSection
          role={response.role}
          projection={response.projection}
        />
      )}

      {/* RESTRICTED ROLE RESULT */}
      {response && !isFullProjectionResponse(response) && (
        <section
          className="ju-proj-panel"
          data-accent="info"
          aria-labelledby="proj-restricted-heading"
        >
          <div className="ju-proj-section-head">
            <h3 id="proj-restricted-heading" className="ju-proj-heading">
              <span className="ju-proj-heading-icon" aria-hidden="true">
                <ShieldCheck size={20} />
              </span>
              Ringkasan Periode Proyeksi
            </h3>
            <span className="ju-proj-status-pill" data-tone="info">
              Peran: {juaraLabel(response.role)}
            </span>
          </div>

          <div className="ju-proj-alert" data-tone="info" role="status" style={{ marginBottom: 16 }}>
            <p className="ju-proj-alert-title">
              <Info size={20} aria-hidden="true" />
              Ringkasan Khusus Non-Keuangan
            </p>
            <p style={{ margin: 0 }}>
              Untuk peran <strong>{juaraLabel(response.role)}</strong>, halaman ini menampilkan
              ikhtisar periode proyeksi tanpa rincian nominal kas atau rasio keuangan klub.
            </p>
          </div>

          <div className="ju-proj-meta-grid">
            <div className="ju-proj-meta-item">
              <span>Jumlah Periode</span>
              <strong>{response.periodCount} bulan</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Status Kelengkapan</span>
              <strong>{juaraLabel(response.completenessStatus)}</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Musim</span>
              <strong>{response.seasonId}</strong>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

function FullProjectionResultSection({
  role,
  projection,
}: {
  role: "OWN" | "CEO" | "FIN"
  projection: Extract<ProjectionPreviewApiSuccess, { projection: unknown }>["projection"]
}) {
  const scrZone = describeScrZone(projection.scr)
  const scrPercentWidth =
    projection.scr.status === "AVAILABLE"
      ? Math.min(100, Math.max(0, Number(BigInt(projection.scr.roundedRatioBps) / BigInt(100))))
      : 0

  return (
    <>
      {/* TOP KPI CARDS */}
      <section aria-label="Ringkasan indikator proyeksi">
        <div className="ju-proj-kpi-grid">
          <article className="ju-proj-kpi" data-tone="info">
            <div className="ju-proj-kpi-head">
              <span className="ju-proj-kpi-label">Kas Akhir Periode</span>
              <span className="ju-proj-kpi-icon" aria-hidden="true">
                <Wallet size={18} />
              </span>
            </div>
            <div className="ju-proj-kpi-value">
              {formatIdrMoney(projection.totals.closingCash)}
            </div>
            <div className="ju-proj-kpi-foot">
              Kas awal: {formatIdrMoney(projection.openingCash)}
            </div>
          </article>

          <article className="ju-proj-kpi" data-tone="success">
            <div className="ju-proj-kpi-head">
              <span className="ju-proj-kpi-label">Total Arus Masuk</span>
              <span className="ju-proj-kpi-icon" aria-hidden="true">
                <ArrowUpRight size={18} />
              </span>
            </div>
            <div className="ju-proj-kpi-value">
              {formatIdrMoney(projection.totals.totalInflow)}
            </div>
            <div className="ju-proj-kpi-foot">
              Pendapatan diakui: {formatIdrMoney(projection.totals.recognizedRevenue)}
            </div>
          </article>

          <article className="ju-proj-kpi" data-tone="maroon">
            <div className="ju-proj-kpi-head">
              <span className="ju-proj-kpi-label">Total Arus Keluar</span>
              <span className="ju-proj-kpi-icon" aria-hidden="true">
                <ArrowDownRight size={18} />
              </span>
            </div>
            <div className="ju-proj-kpi-value">
              {formatIdrMoney(projection.totals.totalOutflow)}
            </div>
            <div className="ju-proj-kpi-foot">
              Beban diakui: {formatIdrMoney(projection.totals.recognizedExpense)}
            </div>
          </article>

          <article className="ju-proj-kpi" data-tone={scrZone.tone}>
            <div className="ju-proj-kpi-head">
              <span className="ju-proj-kpi-label">Rasio Biaya Skuad</span>
              <span className="ju-proj-kpi-icon" aria-hidden="true">
                <TrendingUp size={18} />
              </span>
            </div>
            <div className="ju-proj-kpi-value">
              {projection.scr.status === "AVAILABLE"
                ? formatBpsPercent(projection.scr.roundedRatioBps)
                : "BELUM TERSEDIA"}
            </div>
            <div className="ju-proj-kpi-foot">{scrZone.label}</div>
          </article>
        </div>
      </section>

      {/* SCR STATUS & COMPLETENESS PANEL */}
      <section
        className="ju-proj-panel"
        data-accent={scrZone.tone}
        aria-labelledby="proj-scr-heading"
      >
        <div className="ju-proj-section-head">
          <h3 id="proj-scr-heading" className="ju-proj-heading">
            <span className="ju-proj-heading-icon" data-tone={scrZone.tone} aria-hidden="true">
              {projection.scr.status === "AVAILABLE" ? (
                <CheckCircle2 size={20} />
              ) : (
                <AlertTriangle size={20} />
              )}
            </span>
            Rasio Biaya Skuad &amp; Cakupan Data
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <span className="ju-proj-status-pill" data-tone={scrZone.tone}>
              {scrZone.label}
            </span>
            <span
              className="ju-proj-status-pill"
              data-tone={projection.completeness.status === "COMPLETE" ? "success" : "info"}
            >
              {juaraLabel(projection.completeness.status)}
            </span>
            <span className="ju-proj-status-pill" data-tone="maroon">
              Peran: {juaraLabel(role)}
            </span>
          </div>
        </div>

        <div className="ju-proj-scr-grid">
          {projection.scr.status === "AVAILABLE" ? (
            <div className="ju-proj-scr-card" data-tone={scrZone.tone}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <strong>Rasio SCR: {formatBpsPercent(projection.scr.roundedRatioBps)}</strong>
                <span>
                  Batas Hijau ≤ {formatBpsPercent(projection.scr.thresholdsBps.greenMax)} · Kuning
                  ≤ {formatBpsPercent(projection.scr.thresholdsBps.yellowMax)}
                </span>
              </div>
              <div
                className="ju-proj-scr-bar-track"
                role="progressbar"
                aria-label="Persentase Rasio Biaya Skuad"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={scrPercentWidth}
              >
                <div
                  className="ju-proj-scr-bar-fill"
                  data-tone={scrZone.tone}
                  style={{ width: `${scrPercentWidth}%` }}
                />
              </div>
              <p style={{ margin: 0 }}>{scrZone.summary}</p>
              <div className="ju-proj-scr-stats">
                <div className="ju-proj-stat-box">
                  <span>Biaya Skuad</span>
                  <strong>{formatIdrMoney(projection.scr.numerator)}</strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Pendapatan Acuan</span>
                  <strong>{formatIdrMoney(projection.scr.denominator)}</strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Periode</span>
                  <strong>
                    {projection.horizon.startPeriod} – {projection.horizon.endPeriodInclusive}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="ju-proj-alert" data-tone="warning" role="status">
              <h4 className="ju-proj-alert-title">
                <AlertTriangle size={22} aria-hidden="true" />
                <span>Rasio Biaya Skuad Belum Tersedia</span>
              </h4>
              <p style={{ margin: 0 }}>
                <strong>{describeScrUnavailableReason(projection.scr.reason).label}.</strong>{" "}
                {describeScrUnavailableReason(projection.scr.reason).explanation}
              </p>
              <div className="ju-proj-scr-stats">
                <div className="ju-proj-stat-box">
                  <span>Biaya Skuad</span>
                  <strong>
                    {projection.scr.numerator
                      ? formatIdrMoney(projection.scr.numerator)
                      : "Belum tersedia"}
                  </strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Pendapatan Acuan</span>
                  <strong>
                    {projection.scr.denominator
                      ? formatIdrMoney(projection.scr.denominator)
                      : "Belum tercatat"}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETENESS DETAILS */}
          <div className="ju-proj-meta-item" style={{ alignContent: "start", gap: 12 }}>
            <span>Cakupan Transaksi (Hingga {projection.asOfDate})</span>
            <p style={{ margin: 0 }}>
              Transaksi terhitung: <strong>{projection.completeness.includedEventIds.length}</strong>{" "}
              · Di luar periode: <strong>{projection.completeness.excludedEvents.length}</strong>{" "}
              · Sisa cicilan lanjutan:{" "}
              <strong>{projection.completeness.unrecognizedAmortization.length}</strong>
            </p>

            {projection.completeness.excludedEvents.length > 0 && (
              <div>
                <strong>Transaksi di Luar Periode:</strong>
                <ul className="ju-proj-chip-list">
                  {projection.completeness.excludedEvents.map((ev) => (
                    <li key={ev.eventId} className="ju-proj-chip" data-tone="warning">
                      <code>{ev.eventId}</code> — {describeExclusionReason(ev.reason)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {projection.completeness.unrecognizedAmortization.length > 0 && (
              <div>
                <strong>Sisa Cicilan Setelah Periode Ini:</strong>
                <ul className="ju-proj-chip-list">
                  {projection.completeness.unrecognizedAmortization.map((item) => (
                    <li key={item.eventId} className="ju-proj-chip" data-tone="warning">
                      <code>{item.eventId}</code> — sisa{" "}
                      {formatIdrMoney({
                        amountMinor: item.remainingMinor,
                        currency: "IDR",
                        scale: 2,
                      })}{" "}
                      ({describeExclusionReason(item.reason)})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* MONTHLY PROJECTION TABLE */}
      <section className="ju-proj-panel" data-accent="info" aria-labelledby="proj-table-heading">
        <div className="ju-proj-section-head">
          <h3 id="proj-table-heading" className="ju-proj-heading">
            <span className="ju-proj-heading-icon" aria-hidden="true">
              <CalendarRange size={20} />
            </span>
            Tabel Proyeksi Bulanan ({projection.periods.length} Bulan)
          </h3>
          <p className="ju-proj-muted">Musim {projection.seasonId}</p>
        </div>

        <div
          className="ju-proj-table-wrap"
          role="region"
          aria-label="Tabel proyeksi bulanan — gulir horizontal untuk melihat seluruh kolom"
          tabIndex={0}
        >
          <table className="ju-proj-table">
            <thead>
              <tr>
                <th>Periode</th>
                <th className="ju-proj-th-num">Kas Awal</th>
                <th className="ju-proj-th-num">Arus Masuk</th>
                <th className="ju-proj-th-num">Arus Keluar</th>
                <th className="ju-proj-th-num">Kas Akhir</th>
                <th className="ju-proj-th-num">Pendapatan Diakui</th>
                <th className="ju-proj-th-num">Beban Diakui</th>
                <th className="ju-proj-th-num">Biaya Skuad</th>
                <th className="ju-proj-th-num">Pendapatan Acuan</th>
              </tr>
            </thead>
            <tbody>
              {projection.periods.map((row) => (
                <tr key={row.period}>
                  <td>
                    <span className="ju-proj-period-chip">{row.period}</span>
                  </td>
                  <td className="ju-proj-num">{formatIdrMoney(row.openingCash)}</td>
                  <td className="ju-proj-num ju-proj-num-inflow">
                    {formatIdrMoney(row.totalInflow)}
                  </td>
                  <td className="ju-proj-num ju-proj-num-outflow">
                    {formatIdrMoney(row.totalOutflow)}
                  </td>
                  <td className="ju-proj-num ju-proj-num-closing">
                    {formatIdrMoney(row.closingCash)}
                  </td>
                  <td className="ju-proj-num">{formatIdrMoney(row.recognizedRevenue)}</td>
                  <td className="ju-proj-num">{formatIdrMoney(row.recognizedExpense)}</td>
                  <td className="ju-proj-num">{formatIdrMoney(row.scrNumerator)}</td>
                  <td className="ju-proj-num">{formatIdrMoney(row.scrDenominator)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>TOTAL PERIODE</td>
                <td className="ju-proj-num">{formatIdrMoney(projection.openingCash)}</td>
                <td className="ju-proj-num ju-proj-num-inflow">
                  {formatIdrMoney(projection.totals.totalInflow)}
                </td>
                <td className="ju-proj-num ju-proj-num-outflow">
                  {formatIdrMoney(projection.totals.totalOutflow)}
                </td>
                <td className="ju-proj-num ju-proj-num-closing">
                  {formatIdrMoney(projection.totals.closingCash)}
                </td>
                <td className="ju-proj-num">
                  {formatIdrMoney(projection.totals.recognizedRevenue)}
                </td>
                <td className="ju-proj-num">
                  {formatIdrMoney(projection.totals.recognizedExpense)}
                </td>
                <td className="ju-proj-num">{formatIdrMoney(projection.totals.scrNumerator)}</td>
                <td className="ju-proj-num">
                  {formatIdrMoney(projection.totals.scrDenominator)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </>
  )
}
