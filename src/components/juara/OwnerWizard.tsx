"use client"

import { useEffect, useRef, useState } from "react"
import { playbookGenerateSchema } from "@/lib/juara/validation"
import {
  FORMATION_TEMPLATES,
  TACTICAL_DNA_OPTIONS,
  findDna,
  labelFor,
  resolveFormation,
  type DefensiveLine,
  type Mentality,
  type PassingStyle,
  type Pressing,
  type TacticalProfile,
  type Tempo,
  type Width,
} from "@/lib/juara/tactics"
import { Check, Download, Save } from "lucide-react"
import { chooseLocalDraft, chooseServerDraft, cloneDraft } from "@/lib/juara/draft-recovery"
import { can } from "@/lib/juara/capabilities"
import type { JuaraRole } from "@/lib/juara/rbac"
import { juaraLabel } from "@/lib/juara/labels"

type Draft = {
  leagueTier: "LIGA_1" | "LIGA_2" | "LIGA_3" | "ACADEMY_PRO"
  horizonYears: 1 | 3
  targetOutcome: "CHAMPION" | "PROMOTION" | "TOP_4" | "MID_TABLE_SUSTAINABLE"
  tacticalDna: (typeof TACTICAL_DNA_OPTIONS)[number]["code"]
  formationMode: "AUTO" | "MANUAL"
  baseFormation: string
  mentality: Mentality
  tempo: Tempo
  pressing: Pressing
  defensiveLine: DefensiveLine
  width: Width
  passingStyle: PassingStyle
  philosophy: { star: number; competitive: number; academy: number }
  guardrails: { equity?: number; scrMax: number }
}

interface Generated {
  totalSlots: number
  horizonYears: number
  tacticalDna: string
  tacticalProfile: TacticalProfile
  baseFormation: string
  ageMatrix: { bracket: string; percent: number; slots: number }[]
  gradeQuota: { A: number[]; B: number[]; C: number[] }
  scrStatus: string
  scrThresholdPct: number
}

const formatRupiah = (value: number) =>
  `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value)}`

const PHILOSOPHY_PRESETS = [
  { label: "Berbasis Pemain Bintang", values: { star: 50, competitive: 35, academy: 15 } },
  { label: "Seimbang Inti & Akademi (Rekomendasi)", values: { star: 25, competitive: 45, academy: 30 } },
  { label: "Fokus Pembinaan Akademi", values: { star: 15, competitive: 35, academy: 50 } },
] as const

const PCT_OPTIONS = Array.from({ length: 21 }, (_, i) => i * 5)

const EQUITY_OPTIONS = [
  { value: 2_000_000_000, label: "Rp 2 Miliar" },
  { value: 5_000_000_000, label: "Rp 5 Miliar" },
  { value: 10_000_000_000, label: "Rp 10 Miliar" },
  { value: 15_000_000_000, label: "Rp 15 Miliar" },
  { value: 20_000_000_000, label: "Rp 20 Miliar" },
  { value: 25_000_000_000, label: "Rp 25 Miliar" },
  { value: 35_000_000_000, label: "Rp 35 Miliar" },
  { value: 50_000_000_000, label: "Rp 50 Miliar" },
  { value: 75_000_000_000, label: "Rp 75 Miliar" },
  { value: 100_000_000_000, label: "Rp 100 Miliar" },
  { value: 150_000_000_000, label: "Rp 150 Miliar" },
]

const SCR_OPTIONS = [
  { value: 58, label: "58% — Sangat ketat (zona hijau)" },
  { value: 60, label: "60% — Ketat" },
  { value: 65, label: "65% — Seimbang (rekomendasi)" },
  { value: 70, label: "70% — Moderat" },
  { value: 75, label: "75% — Agresif" },
  { value: 80, label: "80%" },
  { value: 85, label: "85%" },
  { value: 90, label: "90%" },
  { value: 95, label: "95%" },
  { value: 100, label: "100%" },
]

const TARGET_OUTCOMES: Draft["targetOutcome"][] = [
  "CHAMPION",
  "PROMOTION",
  "TOP_4",
  "MID_TABLE_SUSTAINABLE",
]

const INITIAL: Draft = {
  leagueTier: "LIGA_2",
  horizonYears: 1,
  targetOutcome: "CHAMPION",
  tacticalDna: "HIGH_PRESSING",
  formationMode: "AUTO",
  baseFormation: "",
  mentality: "POSITIVE",
  tempo: "HIGH",
  pressing: "VERY_HIGH",
  defensiveLine: "HIGH",
  width: "WIDE",
  passingStyle: "DIRECT",
  philosophy: { star: 25, competitive: 45, academy: 30 },
  guardrails: { equity: 15_000_000_000, scrMax: 65 },
}

const ROLE_SET: JuaraRole[] = [
  "OWNER",
  "CEO",
  "SPORTING_DIRECTOR",
  "HEAD_COACH",
  "FINANCE_CONTROLLER",
  "CLUB_SECRETARY",
]

/** Never invent a financial value: strip equity from a draft for roles that cannot see it. */
function stripEquity(d: Draft): Draft {
  const g: Record<string, unknown> = { ...d.guardrails }
  delete g.equity
  return { ...d, guardrails: g as Draft["guardrails"] }
}

/** Merge server draft with UI defaults but WITHOUT reconstructing equity from defaults. */
function mergeDraft(base: Draft, server: Partial<Draft>, seeEquity: boolean): Draft {
  const merged = {
    ...base,
    ...server,
    philosophy: { ...base.philosophy, ...(server.philosophy ?? {}) },
    guardrails: { ...base.guardrails, ...(server.guardrails ?? {}) },
  } as Draft
  const g: Record<string, unknown> = { ...merged.guardrails }
  delete g.equity
  if (seeEquity) {
    const e = (server.guardrails as Record<string, unknown> | undefined)?.equity
    if (typeof e === "number" && Number.isFinite(e) && e > 0) g.equity = e
  }
  return { ...merged, guardrails: g as Draft["guardrails"] }
}

const LABELS = [
  "Kompetisi & Titik Awal",
  "Horizon & Target Prestasi",
  "Gaya Bermain & Formasi",
  "Komposisi Skuad",
  "Modal & Disiplin Finansial",
]

export default function OwnerWizard() {
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>(stripEquity(INITIAL))
  const [result, setResult] = useState<Generated | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [saveLoading, setSaveLoading] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveResult, setSaveResult] = useState<{ id: string } | null>(null)
  const [draftStatus, setDraftStatus] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [conflict, setConflict] = useState(false)
  const [localBackup, setLocalBackup] = useState<Draft | null>(null)
  const [role, setRole] = useState<JuaraRole | null>(null)
  const [roleResolved, setRoleResolved] = useState(false)
  const [restoredLocal, setRestoredLocal] = useState(false)

  const canSeeEquity = roleResolved && role !== null && can("salary.read", role as JuaraRole)
  const canGenerateRole = roleResolved && role !== null && can("playbook.create", role as JuaraRole)
  const canExportRole = roleResolved && role !== null && can("export.standard", role as JuaraRole)
  const equityReady = !canSeeEquity || (typeof draft.guardrails.equity === "number" && draft.guardrails.equity > 0)
  const canGenerate = canGenerateRole && equityReady
  const canExport = canExportRole && equityReady

  const philosophyTotal =
    draft.philosophy.star + draft.philosophy.competitive + draft.philosophy.academy

  const autoFormation = resolveFormation({
    formationMode: "AUTO",
    baseFormation: "",
    tacticalDna: draft.tacticalDna,
    targetOutcome: draft.targetOutcome,
  }).formation

  const starRef = useRef<HTMLSelectElement>(null)
  const philosophyValid = philosophyTotal === 100
  const philosophyRemainder = 100 - philosophyTotal

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }))
  }

  function applyPhilosophyPreset(values: { star: number; competitive: number; academy: number }) {
    setError(null)
    setDraft((d) => ({ ...d, philosophy: { ...values } }))
  }

  function autoBalancePhilosophy() {
    const academy = 100 - draft.philosophy.star - draft.philosophy.competitive
    if (academy < 0 || academy > 100) {
      setError("Pemain bintang + pemain kompetitif tidak boleh lebih dari 100%.")
      return
    }
    setError(null)
    setDraft((d) => ({ ...d, philosophy: { ...d.philosophy, academy } }))
  }

  function goNext() {
    if (step === 3 && !philosophyValid) {
      setError(
        philosophyRemainder > 0
          ? `Total masih ${philosophyTotal}%. Sisa ${philosophyRemainder}% belum dialokasikan.`
          : `Total ${philosophyTotal}%. Kurangi ${-philosophyRemainder}% dari salah satu komponen.`
      )
      starRef.current?.focus()
      return
    }
    setError(null)
    setStep((s) => s + 1)
  }

  function chooseDna(code: Draft["tacticalDna"]) {
    const preset = TACTICAL_DNA_OPTIONS.find((d) => d.code === code)
    if (!preset) return
    setDraft((d) => ({
      ...d,
      tacticalDna: code,
      mentality: preset.mentality,
      tempo: preset.tempo,
      pressing: preset.pressing,
      defensiveLine: preset.defensiveLine,
      width: preset.width,
      passingStyle: preset.passingStyle,
      baseFormation: d.formationMode === "MANUAL" ? d.baseFormation : "",
    }))
  }

  function setFormationMode(mode: "AUTO" | "MANUAL") {
    setDraft((d) => ({
      ...d,
      formationMode: mode,
      baseFormation:
        mode === "MANUAL"
          ? (d.baseFormation.trim() || autoFormation || FORMATION_TEMPLATES[0].code)
          : "",
    }))
  }

  async function persistDraft() {
    setDraftStatus("Menyimpan draf...")
    try {
      const res = await fetch("/api/juara/v1/vision/draft", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft: canSeeEquity ? draft : stripEquity(draft), expectedRevision: revision }),
      })
      const body = await res.json()
      if (!res.ok) {
        if (body.code === "VERSION_CONFLICT") {
          setLocalBackup(cloneDraft(draft) as unknown as Draft)
        }
        setConflict(body.code === "VERSION_CONFLICT")
        throw new Error(body.error ?? "Gagal menyimpan draf")
      }
      setConflict(false)
      setLocalBackup(null)
      if (typeof body.revision === "number") setRevision(body.revision)
      setDraftStatus("Draf tersimpan")
    } catch (e) {
      setDraftStatus(e instanceof Error ? e.message : "Gagal menyimpan draf")
    }
  }

  async function reloadLatestRevision() {
    setDraftStatus("Memuat versi terbaru...")
    try {
      const res = await fetch("/api/juara/v1/vision/draft", { cache: "no-store" })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? "Gagal memuat versi terbaru")
      const server = body.draft as Record<string, unknown> | null
      if (!server) throw new Error("Belum ada draf tersimpan")
      const merged = mergeDraft(INITIAL, server as Partial<Draft>, canSeeEquity)
      const choice = chooseServerDraft(merged, localBackup as unknown as Record<string, unknown> | null)
      setDraft(choice.draft as unknown as Draft)
      setLocalBackup(choice.localBackup as unknown as Draft | null)
      setRevision(typeof body.revision === "number" ? body.revision : 0)
      setConflict(false)
      setRestoredLocal(false)
      setDraftStatus(choice.status)
    } catch (e) {
      setDraftStatus(e instanceof Error ? e.message : "Gagal memuat versi terbaru")
    }
  }

  function restoreLocalEdit() {
    if (!localBackup) return
    const safeBackup = canSeeEquity ? localBackup : stripEquity(localBackup)
    const choice = chooseLocalDraft(
      safeBackup as unknown as Record<string, unknown>,
      draft as unknown as Record<string, unknown>
    )
    setDraft(choice.draft as unknown as Draft)
    setRestoredLocal(choice.restoredLocal)
    setDraftStatus(choice.status)
  }

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const mr = await fetch("/api/juara/v1/clubs/me", { cache: "no-store", signal: ctrl.signal })
        if (!mr.ok) {
          setRoleResolved(true)
          setDraftStatus("Data klub belum tersedia")
          return
        }
        const mj = await mr.json()
        const rawRole: unknown = mj?.membership?.role
        if (typeof rawRole !== "string" || !ROLE_SET.includes(rawRole as JuaraRole)) {
          setRoleResolved(true)
          setDraftStatus("Data klub belum tersedia")
          return
        }
        const resolved = rawRole as JuaraRole
        const seeEquity = can("salary.read", resolved)
        setRole(resolved)
        setRoleResolved(true)
        const res = await fetch("/api/juara/v1/vision/draft", { cache: "no-store", signal: ctrl.signal })
        if (!res.ok) return
        const body = await res.json()
        if (body.draft && typeof body.draft === "object") {
          setDraft(mergeDraft(INITIAL, body.draft as Partial<Draft>, seeEquity))
          setRevision(typeof body.revision === "number" ? body.revision : 0)
          setDraftStatus("Draf dimuat")
        }
      } catch {
        setRoleResolved(true)
        setDraftStatus("Data klub belum tersedia")
      }
    })()
    return () => ctrl.abort()
  }, [])

  const financeGuard = () =>
    canGenerate ||
    "Aksi ini belum tersedia untuk peran Anda. Hubungi Pemilik klub bila akses data finansial diperlukan."

  async function submit() {
    if (!canGenerate) {
      setError(financeGuard() as string)
      return
    }
    const parsed = playbookGenerateSchema.safeParse(
      canSeeEquity ? draft : { ...draft, guardrails: { ...draft.guardrails, equity: 1 } }
    )
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Periksa kembali pilihan Anda")
      return
    }
    setError(null)
    setSaveResult(null)
    const res = await fetch("/api/juara/v1/playbooks/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    })
    if (!res.ok) {
      setError("Gagal menyusun playbook. Silakan coba lagi.")
      return
    }
    setResult(await res.json())
  }

  async function downloadPdf() {
    if (!canExport) {
      setPdfError(financeGuard() as string)
      return
    }
    const parsed = playbookGenerateSchema.safeParse(
      canSeeEquity ? draft : { ...draft, guardrails: { ...draft.guardrails, equity: 1 } }
    )
    if (!parsed.success) return
    setPdfLoading(true)
    setPdfError(null)
    try {
      const res = await fetch("/api/juara/v1/playbooks/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsed.data,
          meta: { timestamp: new Date().toLocaleString("id-ID") },
        }),
      })
      if (!res.ok) throw new Error("Gagal mengunduh PDF")
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement("a")
      a.href = url
      a.download = "stadione-juara-playbook.pdf"
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : "Gagal mengunduh PDF")
    } finally {
      setPdfLoading(false)
    }
  }

  async function savePlaybook() {
    if (!canGenerate) {
      setSaveError(financeGuard() as string)
      return
    }
    const parsed = playbookGenerateSchema.safeParse(
      canSeeEquity ? draft : { ...draft, guardrails: { ...draft.guardrails, equity: 1 } }
    )
    if (!parsed.success) {
      setSaveError(parsed.error.issues[0]?.message ?? "Periksa kembali pilihan Anda")
      return
    }
    setSaveLoading(true)
    setSaveError(null)
    setSaveResult(null)
    try {
      const res = await fetch("/api/juara/v1/playbooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? "Gagal menyimpan playbook")
      setSaveResult({ id: String(body.id ?? "") })
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Gagal menyimpan playbook")
    } finally {
      setSaveLoading(false)
    }
  }

  const currentEquity = draft.guardrails.equity
  const hasCustomEquity =
    typeof currentEquity === "number" &&
    currentEquity > 0 &&
    !EQUITY_OPTIONS.some((o) => o.value === currentEquity)
  const hasCustomScr = !SCR_OPTIONS.some((o) => o.value === draft.guardrails.scrMax)
  const hasCustomFormation =
    draft.baseFormation.trim().length > 0 &&
    !FORMATION_TEMPLATES.some((f) => f.code === draft.baseFormation)

  return (
    <div className="ju-card">
      <div className="ju-steps" aria-label={`Langkah ${step + 1} dari 5`}>
        {LABELS.map((label, i) => (
          <div key={label} className="ju-step-dot" data-on={i <= step} title={label} />
        ))}
      </div>
      <div className="ju-inline-note" style={{ marginBottom: 18 }}>
        Langkah {step + 1} dari 5 — <strong>{LABELS[step]}</strong>
      </div>

      <div className="ju-field-grid">
        {step === 0 && (
          <label className="ju-field">
            Kasta kompetisi
            <select
              className="ju-input"
              value={draft.leagueTier}
              onChange={(e) => set("leagueTier", e.target.value as Draft["leagueTier"])}
            >
              <option value="LIGA_1">{juaraLabel("LIGA_1")}</option>
              <option value="LIGA_2">{juaraLabel("LIGA_2")}</option>
              <option value="LIGA_3">{juaraLabel("LIGA_3")}</option>
              <option value="ACADEMY_PRO">{juaraLabel("ACADEMY_PRO")}</option>
            </select>
          </label>
        )}

        {step === 1 && (
          <>
            <label className="ju-field">
              Horizon rencana
              <select
                className="ju-input"
                value={draft.horizonYears}
                onChange={(e) => set("horizonYears", Number(e.target.value) as 1 | 3)}
              >
                <option value={1}>1 tahun — akselerasi cepat</option>
                <option value={3}>3 tahun — bangun berkelanjutan</option>
              </select>
            </label>
            <label className="ju-field">
              Target prestasi
              <select
                className="ju-input"
                value={draft.targetOutcome}
                onChange={(e) => set("targetOutcome", e.target.value as Draft["targetOutcome"])}
              >
                {TARGET_OUTCOMES.map((v) => (
                  <option key={v} value={v}>
                    {juaraLabel(v)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}

        {step === 2 && (
          <>
            <div className="ju-field">
              Gaya bermain
              <div className="ju-option-grid">
                {TACTICAL_DNA_OPTIONS.map((o) => (
                  <button
                    key={o.code}
                    type="button"
                    className="ju-option"
                    data-on={draft.tacticalDna === o.code}
                    aria-pressed={draft.tacticalDna === o.code}
                    onClick={() => chooseDna(o.code)}
                  >
                    <b>{o.label}</b>
                    <small>{o.description}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ju-field">
              Formasi
              <div className="ju-segmented" role="group" aria-label="Pilihan formasi">
                <button
                  type="button"
                  data-on={draft.formationMode === "AUTO"}
                  aria-pressed={draft.formationMode === "AUTO"}
                  onClick={() => setFormationMode("AUTO")}
                >
                  Otomatis
                </button>
                <button
                  type="button"
                  data-on={draft.formationMode === "MANUAL"}
                  aria-pressed={draft.formationMode === "MANUAL"}
                  onClick={() => setFormationMode("MANUAL")}
                >
                  Pilih Sendiri
                </button>
              </div>
              {draft.formationMode === "AUTO" ? (
                <div className="ju-auto-note">
                  Formasi direkomendasikan otomatis sesuai gaya bermain dan target: <b>{autoFormation}</b>.
                  Alternatif lain untuk gaya ini: {findDna(draft.tacticalDna)?.suggestedFormations.join(" · ")}.
                </div>
              ) : (
                <label className="ju-field">
                  Pilih formasi
                  <select
                    className="ju-input"
                    value={draft.baseFormation}
                    onChange={(e) => set("baseFormation", e.target.value)}
                  >
                    {hasCustomFormation && (
                      <option value={draft.baseFormation}>{draft.baseFormation} (tersimpan)</option>
                    )}
                    {FORMATION_TEMPLATES.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.label} — {f.description}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="ju-field">
              <span>
                Detail taktik{" "}
                <small className="ju-inline-note">(sesuaikan tempo, tekanan, dan lebar permainan)</small>
              </span>
              <div className="ju-param-grid">
                <label className="ju-field">
                  Mentalitas
                  <select
                    className="ju-input"
                    value={draft.mentality}
                    onChange={(e) => set("mentality", e.target.value as Mentality)}
                  >
                    {["DEFENSIVE", "BALANCED", "POSITIVE", "ATTACKING"].map((v) => (
                      <option key={v} value={v}>
                        {labelFor("mentality", v)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ju-field">
                  Tempo
                  <select
                    className="ju-input"
                    value={draft.tempo}
                    onChange={(e) => set("tempo", e.target.value as Tempo)}
                  >
                    {["LOW", "STANDARD", "HIGH"].map((v) => (
                      <option key={v} value={v}>
                        {labelFor("tempo", v)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ju-field">
                  Tekanan (Pressing)
                  <select
                    className="ju-input"
                    value={draft.pressing}
                    onChange={(e) => set("pressing", e.target.value as Pressing)}
                  >
                    {["LOW", "MEDIUM", "HIGH", "VERY_HIGH"].map((v) => (
                      <option key={v} value={v}>
                        {labelFor("pressing", v)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ju-field">
                  Garis pertahanan
                  <select
                    className="ju-input"
                    value={draft.defensiveLine}
                    onChange={(e) => set("defensiveLine", e.target.value as DefensiveLine)}
                  >
                    {["DEEP", "STANDARD", "HIGH"].map((v) => (
                      <option key={v} value={v}>
                        {labelFor("defensiveLine", v)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ju-field">
                  Lebar permainan
                  <select
                    className="ju-input"
                    value={draft.width}
                    onChange={(e) => set("width", e.target.value as Width)}
                  >
                    {["NARROW", "STANDARD", "WIDE"].map((v) => (
                      <option key={v} value={v}>
                        {labelFor("width", v)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ju-field">
                  Arah umpan
                  <select
                    className="ju-input"
                    value={draft.passingStyle}
                    onChange={(e) => set("passingStyle", e.target.value as PassingStyle)}
                  >
                    {["DIRECT", "MIXED", "POSSESSION"].map((v) => (
                      <option key={v} value={v}>
                        {labelFor("passingStyle", v)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="ju-field">
              <span>Pilih pola komposisi skuad</span>
              <div className="ju-option-grid">
                {PHILOSOPHY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="ju-option"
                    data-on={
                      draft.philosophy.star === preset.values.star &&
                      draft.philosophy.competitive === preset.values.competitive &&
                      draft.philosophy.academy === preset.values.academy
                    }
                    onClick={() => applyPhilosophyPreset(preset.values)}
                  >
                    <b>{preset.label}</b>
                    <small>
                      {preset.values.star}% Bintang · {preset.values.competitive}% Inti · {preset.values.academy}% Akademi
                    </small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ju-param-grid">
              {(["star", "competitive", "academy"] as const).map((k, index) => {
                const val = draft.philosophy[k]
                const opts = PCT_OPTIONS.includes(val) ? PCT_OPTIONS : [...PCT_OPTIONS, val].sort((a, b) => a - b)
                return (
                  <label className="ju-field" key={k}>
                    {k === "star" ? "Pemain bintang (%)" : k === "competitive" ? "Pemain kompetitif (%)" : "Produk akademi (%)"}
                    <select
                      ref={index === 0 ? starRef : undefined}
                      className="ju-input"
                      aria-invalid={!philosophyValid}
                      aria-describedby="philosophy-total"
                      value={val}
                      onChange={(e) => {
                        setError(null)
                        setDraft((d) => ({
                          ...d,
                          philosophy: { ...d.philosophy, [k]: Number(e.target.value) },
                        }))
                      }}
                    >
                      {opts.map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </div>

            <div
              id="philosophy-total"
              role="status"
              aria-live="polite"
              className={philosophyValid ? "ju-notice" : "ju-error"}
            >
              Total {philosophyTotal}% —{" "}
              {philosophyValid
                ? "tepat 100%, siap lanjut."
                : philosophyRemainder > 0
                  ? `kurang ${philosophyRemainder}%.`
                  : `lebih ${-philosophyRemainder}%.`}
            </div>
            {!philosophyValid && (
              <button
                type="button"
                className="ju-btn"
                onClick={autoBalancePhilosophy}
                disabled={draft.philosophy.star + draft.philosophy.competitive > 100}
              >
                Isi sisa ke produk akademi
              </button>
            )}
          </>
        )}

        {step === 4 && (
          <>
            {canSeeEquity ? (
              <label className="ju-field">
                Modal pemilik klub
                <select
                  className="ju-input"
                  value={currentEquity ?? ""}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      guardrails: { ...d.guardrails, equity: Number(e.target.value) },
                    }))
                  }
                >
                  <option value="" disabled>
                    Pilih pagu modal klub
                  </option>
                  {hasCustomEquity && currentEquity && (
                    <option value={currentEquity}>{formatRupiah(currentEquity)} (tersimpan)</option>
                  )}
                  {EQUITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="ju-inline-note" role="status">
                Rincian modal klub dikelola oleh Pemilik klub dan tim Keuangan.
              </p>
            )}
            <label className="ju-field">
              Batas rasio biaya skuad (SCR maksimum)
              <select
                className="ju-input"
                value={draft.guardrails.scrMax}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    guardrails: { ...d.guardrails, scrMax: Number(e.target.value) },
                  }))
                }
              >
                {hasCustomScr && <option value={draft.guardrails.scrMax}>{draft.guardrails.scrMax}% (tersimpan)</option>}
                {SCR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <small className="ju-inline-note">Rekomendasi aman di kisaran 58%–65% dari pendapatan klub.</small>
            </label>
          </>
        )}
      </div>

      {error && (
        <div className="ju-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 22 }}>
          <div className="ju-grid ju-grid-4">
            <div className="ju-card">
              <div className="ju-kpi-label">Formasi</div>
              <div className="ju-kpi-value" style={{ fontSize: 24 }}>{result.baseFormation}</div>
            </div>
            <div className="ju-card">
              <div className="ju-kpi-label">Gaya main</div>
              <div className="ju-kpi-value" style={{ fontSize: 20 }}>
                {result.tacticalProfile.dnaLabel || juaraLabel(result.tacticalDna)}
              </div>
            </div>
            <div className="ju-card">
              <div className="ju-kpi-label">Total slot</div>
              <div className="ju-kpi-value">{result.totalSlots}</div>
            </div>
            <div className="ju-card">
              <div className="ju-kpi-label">Batas SCR Anda</div>
              <div className="ju-kpi-value" style={{ fontSize: 24 }}>{result.scrThresholdPct}%</div>
              <div className="ju-kpi-foot">Batas disiplin belanja skuad Anda</div>
            </div>
          </div>

          <div className="ju-auto-note" style={{ marginTop: 14 }}>
            Profil taktik: mentalitas <b>{labelFor("mentality", result.tacticalProfile.mentality)}</b>,
            tempo <b>{labelFor("tempo", result.tacticalProfile.tempo)}</b>,
            tekanan <b>{labelFor("pressing", result.tacticalProfile.pressing)}</b>,
            garis pertahanan <b>{labelFor("defensiveLine", result.tacticalProfile.defensiveLine)}</b>,
            lebar <b>{labelFor("width", result.tacticalProfile.width)}</b>,
            arah umpan <b>{labelFor("passingStyle", result.tacticalProfile.passingStyle)}</b>.
            Formasi saat menguasai bola <b>{result.tacticalProfile.formationInPossession}</b>,
            saat bertahan <b>{result.tacticalProfile.formationOutOfPossession}</b>.
          </div>

          <div className="ju-section-title">Matriks usia</div>
          <div className="ju-card">
            <table className="ju-table">
              <thead>
                <tr>
                  <th>Kelompok usia</th>
                  <th>Porsi</th>
                  <th>Slot</th>
                </tr>
              </thead>
              <tbody>
                {result.ageMatrix.map((a) => (
                  <tr key={a.bracket}>
                    <td>{a.bracket}</td>
                    <td>{a.percent}%</td>
                    <td>{a.slots}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ju-section-title">Kuota grade pemain</div>
          <div className="ju-card">
            <table className="ju-table">
              <thead>
                <tr>
                  <th>Grade</th>
                  <th>Kuota</th>
                  <th>Porsi gaji</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>A</td><td>{result.gradeQuota.A[0]}–{result.gradeQuota.A[1]}</td><td>45–50%</td></tr>
                <tr><td>B</td><td>{result.gradeQuota.B[0]}–{result.gradeQuota.B[1]}</td><td>35–40%</td></tr>
                <tr><td>C</td><td>{result.gradeQuota.C[0]}–{result.gradeQuota.C[1]}</td><td>10–15%</td></tr>
              </tbody>
            </table>
          </div>

          <div className="ju-auto-note" style={{ marginTop: 14 }}>
            {canSeeEquity && typeof draft.guardrails.equity === "number" ? (
              <>Modal pemilik yang dipilih: <b>{formatRupiah(draft.guardrails.equity)}</b>. </>
            ) : (
              "Rincian modal dikelola oleh Pemilik klub dan tim Keuangan. "
            )}
            Ilustrasi cicilan transfer: Rp 1.650.000.000 / 36 bulan = Rp 550.000.000 per tahun
            (contoh simulasi cicilan 3 tahun).
          </div>

          <div className="ju-actions" style={{ marginTop: 18 }}>
            <button
              className="ju-btn ju-btn-primary"
              type="button"
              onClick={downloadPdf}
              disabled={pdfLoading || !canExport}
            >
              <Download size={15} aria-hidden="true" /> {pdfLoading ? "Mengunduh..." : "Unduh PDF"}
            </button>
            <button className="ju-btn" type="button" onClick={savePlaybook} disabled={saveLoading}>
              <Save size={15} aria-hidden="true" /> {saveLoading ? "Menyimpan..." : "Simpan ke Arsip"}
            </button>
            {saveResult && (
              <span
                className="ju-notice"
                role="status"
                style={{ display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}
              >
                <Check size={14} aria-hidden="true" /> Playbook berhasil disimpan ke arsip klub.
                <a className="ju-btn" href={`/juara/playbooks?id=${encodeURIComponent(saveResult.id)}`}>
                  Buka arsip
                </a>
              </span>
            )}
            {pdfError && <span className="ju-error" role="alert">{pdfError}</span>}
            {saveError && <span className="ju-error" role="alert">{saveError}</span>}
          </div>
        </div>
      )}

      {conflict && (
        <div className="ju-error ju-wizard-alert" role="alert">
          <span>
            Draf klub telah diperbarui anggota tim lain. Klik <b>Muat versi terbaru</b> untuk melihat pembaruan;
            edit lokal Anda tetap tersimpan sebagai salinan.
          </span>
          <button type="button" className="ju-btn" onClick={reloadLatestRevision}>
            Muat versi terbaru
          </button>
        </div>
      )}

      {localBackup && !conflict && (
        <div className="ju-notice ju-backup-note" role="status">
          <span>
            {restoredLocal
              ? "Perubahan Anda sudah dipulihkan. Pilih Simpan draf untuk menyimpan."
              : "Versi terbaru telah dimuat. Salinan perubahan Anda tetap tersedia bila ingin dipulihkan."}
          </span>
          <button type="button" className="ju-btn" onClick={restoreLocalEdit}>
            Pulihkan edit saya
          </button>
        </div>
      )}

      <div className="ju-wizard-nav">
        <button className="ju-btn ju-wizard-save" type="button" onClick={persistDraft}>
          Simpan draf
        </button>
        {draftStatus && (
          <span className="ju-inline-note ju-wizard-status" role="status">
            {draftStatus}
          </span>
        )}
        <button className="ju-btn" type="button" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          Kembali
        </button>
        {step < 4 ? (
          <button
            className="ju-btn ju-btn-primary"
            type="button"
            data-muted={step === 3 && !philosophyValid}
            onClick={goNext}
          >
            Lanjut
          </button>
        ) : (
          <button className="ju-btn ju-btn-primary" type="button" onClick={submit}>
            Buat Playbook
          </button>
        )}
      </div>
    </div>
  )
}
