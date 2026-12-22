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
        // Align the untouched initial sample preset to the active session's clubId.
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

  const handleAsOfChange = useCallback(
    (nextAsOf: string) => {
      setAsOfDate(nextAsOf)
      const derived = deriveHorizonMonths(startPeriod, nextAsOf)
      if (derived !== null && derived <= W08_MAX_HORIZON_UI) {
        setHorizonMonths(String(derived))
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
          error: "Respons pratinjau tidak sesuai kontrak W08.",
        })
      }
    } catch {
      setApiError({
        ok: false,
        code: "NETWORK_ERROR",
        error: "Tidak dapat terhubung ke endpoint pratinjau proyeksi.",
      })
    } finally {
      setLoading(false)
    }
  }, [rawJson, startPeriod, asOfDate, openingCashRupiah, clubId, submitPreview])

  const monthEndValid = isCalendarMonthEnd(asOfDate)
  const derivedHorizon = deriveHorizonMonths(startPeriod, asOfDate)
  const errorMeta = apiError ? describeErrorCode(apiError.code) : null

  return (
    <div className="ju-proj">
      {/* BRANDING BANNER ONLY: monochrome dark surface + single crimson accent */}
      <section className="ju-proj-hero" aria-labelledby="w08-hero-title">
        <div className="ju-proj-hero-copy">
          <p className="ju-proj-kicker">JUARA W08 · PROYEKSI BULANAN</p>
          <h2 id="w08-hero-title" className="ju-proj-title">
            Pratinjau Arus Kas &amp; SCR
          </h2>
          <p className="ju-proj-subtitle">
            Uji proyeksi bulanan dari event finansial W07 secara deterministik. Mode pratinjau ini
            tidak menulis database dan menerapkan pembatasan DTO sesuai peran keanggotaan
            {clubName ? ` (${clubName})` : ""}.
          </p>
        </div>
        <div className="ju-proj-hero-actions">
          <span className="ju-proj-hero-tag">
            <ShieldCheck size={18} aria-hidden="true" />
            PREVIEW ONLY · TANPA TULIS DB
          </span>
          <button
            type="button"
            className="ju-proj-btn ju-proj-btn-on-dark"
            onClick={() => void runPreview()}
            disabled={loading}
          >
            <Play size={18} aria-hidden="true" />
            {loading ? "Menghitung..." : "Jalankan Pratinjau"}
          </button>
        </div>
      </section>

      {/* INPUT & PARAMETERS PANEL */}
      <section className="ju-proj-panel" data-accent="maroon" aria-labelledby="w08-input-heading">
        <div className="ju-proj-section-head">
          <h3 id="w08-input-heading" className="ju-proj-heading">
            <span className="ju-proj-heading-icon" data-tone="maroon" aria-hidden="true">
              <FileJson size={20} />
            </span>
            Input Event W07 &amp; Parameter Horizon
          </h3>
          <span
            className="ju-proj-horizon-pill"
            data-tone={monthEndValid && derivedHorizon !== null ? "info" : "warning"}
          >
            <CalendarRange size={18} aria-hidden="true" />
            {monthEndValid && derivedHorizon !== null
              ? `${startPeriod} s.d. ${asOfDate.slice(0, 7)} (${derivedHorizon} bulan · akhir bulan valid)`
              : "Periksa format periode & akhir bulan as-of"}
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
              <label htmlFor="w08-start-period" className="ju-proj-label">
                Periode Mulai (YYYY-MM)
              </label>
              <input
                id="w08-start-period"
                name="startPeriod"
                type="text"
                inputMode="numeric"
                className="ju-proj-input"
                value={startPeriod}
                onChange={(e) => handleStartPeriodChange(e.target.value)}
                placeholder="2026-07"
                disabled={loading}
              />
              <p className="ju-proj-hint">Bulan awal horizon proyeksi.</p>
            </div>

            <div className="ju-proj-field">
              <label htmlFor="w08-horizon-months" className="ju-proj-label">
                Horizon (Bulan, 1–{W08_MAX_HORIZON_UI})
              </label>
              <input
                id="w08-horizon-months"
                name="horizonMonths"
                type="number"
                min={1}
                max={W08_MAX_HORIZON_UI}
                step={1}
                className="ju-proj-input"
                value={horizonMonths}
                onChange={(e) => handleHorizonChange(e.target.value)}
                disabled={loading}
              />
              <p className="ju-proj-hint">Otomatis menghitung tanggal akhir bulan as-of.</p>
            </div>

            <div className="ju-proj-field">
              <label htmlFor="w08-as-of-date" className="ju-proj-label">
                As-Of Akhir Bulan (YYYY-MM-DD)
              </label>
              <input
                id="w08-as-of-date"
                name="asOfDate"
                type="text"
                inputMode="numeric"
                className="ju-proj-input"
                value={asOfDate}
                onChange={(e) => handleAsOfChange(e.target.value)}
                placeholder="2026-09-30"
                disabled={loading}
              />
              <p className="ju-proj-hint">Wajib hari terakhir bulan kalender.</p>
            </div>

            <div className="ju-proj-field">
              <label htmlFor="w08-opening-cash" className="ju-proj-label">
                Kas Awal (IDR, untuk array event)
              </label>
              <input
                id="w08-opening-cash"
                name="openingCashRupiah"
                type="text"
                inputMode="numeric"
                className="ju-proj-input"
                value={openingCashRupiah}
                onChange={(e) => {
                  setOpeningCashRupiah(e.target.value)
                  markStale()
                }}
                placeholder="2500000000"
                disabled={loading}
              />
              <p className="ju-proj-hint">Dipakai jika menempel array event W07 mentah.</p>
            </div>
          </div>

          <div className="ju-proj-preset-bar" role="group" aria-label="Contoh payload sintetis">
            <span className="ju-proj-preset-label">Muat contoh sintetis:</span>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-success"
              onClick={() => applyPreset("healthy")}
              disabled={loading}
            >
              Contoh Lengkap (SCR Hijau)
            </button>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-warning"
              onClick={() => applyPreset("unavailable")}
              disabled={loading}
            >
              Contoh SCR Unavailable
            </button>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-danger"
              onClick={() => applyPreset("supersedes")}
              disabled={loading}
            >
              Contoh Error Supersedes
            </button>
          </div>

          <div className="ju-proj-field">
            <label htmlFor="w08-events-json" className="ju-proj-label">
              Tempel JSON Event W07 atau Payload Proyeksi W08
            </label>
            <textarea
              id="w08-events-json"
              name="eventsJson"
              className="ju-proj-textarea"
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value)
                markStale()
              }}
              aria-describedby="w08-json-hint"
              spellCheck={false}
              disabled={loading}
            />
            <p id="w08-json-hint" className="ju-proj-hint">
              Mendukung objek payload W08 lengkap maupun array event W07 langsung. Kontrol Periode
              Mulai dan As-Of di atas akan diterapkan saat mengirim pratinjau. Batas ukuran body 1
              MB.
            </p>
          </div>

          <div className="ju-proj-actions">
            <button type="submit" className="ju-proj-btn ju-proj-btn-primary" disabled={loading}>
              <Calculator size={18} aria-hidden="true" />
              {loading ? "Memproses Pratinjau..." : "Hitung Pratinjau Proyeksi"}
            </button>
            <button
              type="button"
              className="ju-proj-btn ju-proj-btn-maroon-outline"
              onClick={clearInput}
              disabled={loading}
            >
              <RotateCcw size={18} aria-hidden="true" />
              Bersihkan JSON
            </button>
          </div>
        </form>
      </section>

      {/* STALE INPUT NOTICE */}
      {staleNotice && (
        <div className="ju-proj-alert" data-tone="info" role="status">
          <p className="ju-proj-alert-title">
            <Info size={20} aria-hidden="true" />
            Input telah diubah
          </p>
          <p className="ju-proj-muted">
            Hasil yang tampil di bawah berasal dari pratinjau sebelumnya. Klik Hitung Pratinjau
            Proyeksi untuk memperbarui hasil.
          </p>
        </div>
      )}

      {/* EXPLICIT ERROR ALERT */}
      {apiError && errorMeta && (
        <section className="ju-proj-alert" data-tone={errorMeta.tone} role="alert">
          <h3 className="ju-proj-alert-title">
            <ShieldAlert size={22} aria-hidden="true" />
            <span>{errorMeta.title}</span>
            <span className="ju-proj-code">{apiError.code}</span>
          </h3>
          <p style={{ margin: 0 }}>{apiError.error}</p>
          <p style={{ margin: 0 }}>{errorMeta.guidance}</p>
          {Array.isArray(apiError.issues) && apiError.issues.length > 0 && (
            <ul className="ju-proj-issue-list">
              {apiError.issues.map((item, idx) => (
                <li key={`${item.code}-${item.path}-${idx}`}>
                  <strong>{item.code}</strong> · <code>{item.path}</code>: {item.message}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* FULL ROLE PROJECTION RESULT (OWN / CEO / FIN) */}
      {response && isFullProjectionResponse(response) && (
        <FullProjectionResultSection
          role={response.role}
          projection={response.projection}
        />
      )}

      {/* RESTRICTED ROLE RESULT (SPO / COA / SEC) */}
      {response && !isFullProjectionResponse(response) && (
        <section
          className="ju-proj-panel"
          data-accent="info"
          aria-labelledby="w08-restricted-heading"
        >
          <div className="ju-proj-section-head">
            <h3 id="w08-restricted-heading" className="ju-proj-heading">
              <span className="ju-proj-heading-icon" aria-hidden="true">
                <ShieldCheck size={20} />
              </span>
              Ringkasan Metadata Proyeksi (Peran Terbatas)
            </h3>
            <span className="ju-proj-status-pill" data-tone="info">
              PERAN {response.role} · TANPA NOMINAL
            </span>
          </div>

          <div className="ju-proj-alert" data-tone="info" role="status" style={{ marginBottom: 16 }}>
            <p className="ju-proj-alert-title">
              <Info size={20} aria-hidden="true" />
              Pembatasan Akses Finansial Aktif
            </p>
            <p style={{ margin: 0 }}>
              Sesuai kebijakan RBAC JUARA, peran <strong>{response.role}</strong> hanya menerima
              metadata agregat proyeksi. Nilai nominal kas, rasio SCR, identitas event, dan detail
              eksklusi tidak dikirim oleh server.
            </p>
          </div>

          <div className="ju-proj-meta-grid">
            <div className="ju-proj-meta-item">
              <span>Jumlah Periode</span>
              <strong>{response.periodCount} bulan</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Status Kelengkapan</span>
              <strong>{response.completenessStatus}</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Musim</span>
              <strong>{response.seasonId}</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Versi Kebijakan</span>
              <strong>{response.policyVersion}</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Versi Model</span>
              <strong>{response.modelVersion}</strong>
            </div>
            <div className="ju-proj-meta-item">
              <span>Field Tidak Tersedia</span>
              <strong>
                {response.unavailableFieldNames.length > 0
                  ? response.unavailableFieldNames.join(", ")
                  : "Tidak ada"}
              </strong>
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
      <section aria-label="Ringkasan KPI proyeksi">
        <div className="ju-proj-kpi-grid">
          <article className="ju-proj-kpi" data-tone="info">
            <div className="ju-proj-kpi-head">
              <span className="ju-proj-kpi-label">Kas Akhir Horizon</span>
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
              <span className="ju-proj-kpi-label">Total SCR Horizon</span>
              <span className="ju-proj-kpi-icon" aria-hidden="true">
                <TrendingUp size={18} />
              </span>
            </div>
            <div className="ju-proj-kpi-value">
              {projection.scr.status === "AVAILABLE"
                ? formatBpsPercent(projection.scr.roundedRatioBps)
                : "TIDAK TERSEDIA"}
            </div>
            <div className="ju-proj-kpi-foot">{scrZone.label}</div>
          </article>
        </div>
      </section>

      {/* SCR STATUS & COMPLETENESS PANEL */}
      <section
        className="ju-proj-panel"
        data-accent={scrZone.tone}
        aria-labelledby="w08-scr-heading"
      >
        <div className="ju-proj-section-head">
          <h3 id="w08-scr-heading" className="ju-proj-heading">
            <span className="ju-proj-heading-icon" data-tone={scrZone.tone} aria-hidden="true">
              {projection.scr.status === "AVAILABLE" ? (
                <CheckCircle2 size={20} />
              ) : (
                <AlertTriangle size={20} />
              )}
            </span>
            Total SCR &amp; Kelengkapan Data
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <span className="ju-proj-status-pill" data-tone={scrZone.tone}>
              {scrZone.label}
            </span>
            <span
              className="ju-proj-status-pill"
              data-tone={projection.completeness.status === "COMPLETE" ? "success" : "info"}
            >
              {projection.completeness.status === "COMPLETE"
                ? "DATA LENGKAP"
                : "DATA PARSIAL"}
            </span>
            <span className="ju-proj-status-pill" data-tone="maroon">
              PERAN {role}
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
                <strong>
                  Rasio SCR: {formatBpsPercent(projection.scr.roundedRatioBps)} (
                  {projection.scr.roundedRatioBps} bps)
                </strong>
                <span>
                  Batas Hijau ≤ {formatBpsPercent(projection.scr.thresholdsBps.greenMax)} · Kuning
                  ≤ {formatBpsPercent(projection.scr.thresholdsBps.yellowMax)}
                </span>
              </div>
              <div
                className="ju-proj-scr-bar-track"
                role="progressbar"
                aria-label="Persentase Squad Cost Ratio"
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
                  <span>Pembilang SCR</span>
                  <strong>{formatIdrMoney(projection.scr.numerator)}</strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Penyebut SCR</span>
                  <strong>{formatIdrMoney(projection.scr.denominator)}</strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Horizon</span>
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
                <span>SCR Tidak Tersedia (UNAVAILABLE)</span>
                <span className="ju-proj-code">{projection.scr.reason}</span>
              </h4>
              <p style={{ margin: 0 }}>
                <strong>{describeScrUnavailableReason(projection.scr.reason).label}.</strong>{" "}
                {describeScrUnavailableReason(projection.scr.reason).explanation}
              </p>
              <div className="ju-proj-scr-stats">
                <div className="ju-proj-stat-box">
                  <span>Pembilang SCR</span>
                  <strong>
                    {projection.scr.numerator
                      ? formatIdrMoney(projection.scr.numerator)
                      : "Tidak tersedia"}
                  </strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Penyebut SCR</span>
                  <strong>
                    {projection.scr.denominator
                      ? formatIdrMoney(projection.scr.denominator)
                      : "Tidak ada kontribusi"}
                  </strong>
                </div>
                <div className="ju-proj-stat-box">
                  <span>Field Unavailable</span>
                  <strong>{projection.scr.unavailableFields.join(", ")}</strong>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETENESS DETAILS */}
          <div className="ju-proj-meta-item" style={{ alignContent: "start", gap: 12 }}>
            <span>Ringkasan Cakupan Horizon (As-Of {projection.asOfDate})</span>
            <p style={{ margin: 0 }}>
              Event masuk horizon: <strong>{projection.completeness.includedEventIds.length}</strong>{" "}
              · Event dieksklusi: <strong>{projection.completeness.excludedEvents.length}</strong>{" "}
              · Sisa amortisasi pasca as-of:{" "}
              <strong>{projection.completeness.unrecognizedAmortization.length}</strong>
            </p>

            {projection.completeness.excludedEvents.length > 0 && (
              <div>
                <strong>Event di Luar Horizon:</strong>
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
                <strong>Amortisasi Belum Diakui (Setelah As-Of):</strong>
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

            {projection.completeness.unavailableFields.length > 0 && (
              <div>
                <strong>Field Unavailable:</strong>
                <ul className="ju-proj-chip-list">
                  {projection.completeness.unavailableFields.map((uf) => (
                    <li key={`${uf.field}-${uf.reason}`} className="ju-proj-chip" data-tone="warning">
                      <code>{uf.field}</code> — {uf.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* MONTHLY PROJECTION TABLE */}
      <section className="ju-proj-panel" data-accent="info" aria-labelledby="w08-table-heading">
        <div className="ju-proj-section-head">
          <h3 id="w08-table-heading" className="ju-proj-heading">
            <span className="ju-proj-heading-icon" aria-hidden="true">
              <CalendarRange size={20} />
            </span>
            Tabel Proyeksi Bulanan ({projection.periods.length} Bulan)
          </h3>
          <p className="ju-proj-muted">
            Musim {projection.seasonId} · {projection.policyVersion} / {projection.modelVersion}
          </p>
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
                <th className="ju-proj-th-num">SCR Pembilang</th>
                <th className="ju-proj-th-num">SCR Penyebut</th>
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
                <td>TOTAL HORIZON</td>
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
