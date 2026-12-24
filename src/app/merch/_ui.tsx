"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { drawKit, type KitSpec } from "@/lib/merch/svg"
import { PALETTES, PRODUCT_BASE_IDR } from "@/lib/merch/catalog"
import { loginHref } from "@/lib/merch/login-redirect"
import { stepValue } from "@/lib/merch/form-helpers"
import { ArtPreview } from "./_art"
import { stateLabel, type StatusStep } from "@/lib/merch/status-labels"

export type JsonResult<T = any> = { ok: boolean; status: number; data: T }

export async function api<T = any>(url: string, init?: RequestInit): Promise<JsonResult<T>> {
  let res: Response
  try {
    res = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers || {}),
      },
    })
  } catch {
    return { ok: false, status: 0, data: { ok: false, error: "Koneksi bermasalah. Coba lagi sebentar." } as any }
  }
  let data: any = null
  let text = ""
  try { text = await res.text() } catch { /* ignore */ }
  try { data = text ? JSON.parse(text) : null } catch { data = { ok: res.ok, error: text.slice(0, 300) } }
  return { ok: res.ok && data?.ok !== false, status: res.status, data }
}

export const postJson = <T = any>(url: string, body: unknown) =>
  api<T>(url, { method: "POST", body: JSON.stringify(body) })
export const patchJson = <T = any>(url: string, body: unknown) =>
  api<T>(url, { method: "PATCH", body: JSON.stringify(body) })

export { fmtIdr } from "@/lib/merch/money"

export function fmtDate(v: unknown): string {
  if (!v) return "-"
  const d = new Date(String(v))
  if (!Number.isFinite(d.getTime())) return "-"
  return d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })
}

export function paletteOf(i: unknown): string[] {
  const p = (PALETTES as readonly (readonly string[])[])[Number(i) || 0] || PALETTES[0]
  return [...p]
}

export function paletteIndex(colors: unknown): number {
  const key = JSON.stringify(colors || [])
  const idx = (PALETTES as readonly (readonly string[])[]).findIndex(p => JSON.stringify([...p]) === key)
  return idx >= 0 ? idx : 0
}

export function designToKit(d: any, withLogo = true): KitSpec {
  if (!d) return { product: "Bola", template: 0, colors: paletteOf(0) }
  return {
    product: d.product || "Bola",
    template: Number(d.template) || 0,
    colors: Array.isArray(d.colors) && d.colors.length === 3 ? d.colors : paletteOf(0),
    logo: withLogo && d.logo_asset_id ? `/api/merch/assets/${d.logo_asset_id}` : (d.logo || undefined),
    font: Number(d.font) || 0,
    collar: d.collar || "Bulat",
    sleeve: d.sleeve || "Pendek",
    name: d.name_text ?? d.name ?? "",
    number: d.number_text ?? d.number ?? "",
    position: Number(d.position) || 0,
    art: d.art || null,
  }
}

export function defaultSpec(product: string = "Bola") {
  return {
    product,
    template: 0,
    colors: paletteOf(0),
    font: 0,
    collar: "Bulat",
    sleeve: "Pendek",
    name: "",
    number: "",
    position: 0,
  }
}

export function basePriceOf(product: string): number {
  return (PRODUCT_BASE_IDR as Record<string, number>)[product] ?? 89_000
}

/** Renders the resolution-independent 2D SVG preview client-side (avoids SSR id mismatch). */
export function KitPreview({ spec, back = false, spin = false, className = "" }: {
  spec: KitSpec
  back?: boolean
  spin?: boolean
  className?: string
}) {
  const [mounted, setMounted] = useState(false)
  const [angle, setAngle] = useState(0)
  useEffect(() => setMounted(true), [])
  useEffect(() => {
    if (!spin) { setAngle(0); return }
    const id = window.setInterval(() => setAngle(a => (a + 15) % 360), 90)
    return () => window.clearInterval(id)
  }, [spin])
  if (spec.art) return <ArtPreview spec={spec} back={back} className={className} />
  if (!mounted) return <div className={"kit-ph " + className} aria-hidden="true" />
  const svg = drawKit(spec, back, spin ? angle : 0)
  return (
    <div
      className={"kit-wrap " + className}
      role="img"
      aria-label={`Pratinjau ${spec.product || "produk"}${back ? " tampak belakang" : " tampak depan"}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

export function useMe() {
  const [me, setMe] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    const r = await api("/api/merch/my")
    if (r.ok) setMe(r.data)
    else setMe(null)
    setLoading(false)
    return r
  }, [])
  useEffect(() => { load() }, [load])
  return { me, loading, reload: load, setMe }
}

export function Pill({ tone = "", children }: { tone?: "" | "lime" | "ok" | "warn" | "danger"; children: React.ReactNode }) {
  return <span className={`m-pill ${tone ? "m-pill-" + tone : ""}`}>{children}</span>
}

const STATE_TONE: Record<string, "lime" | "ok" | "warn" | "danger" | ""> = {
  paid: "ok", processed: "ok", approved: "ok", delivered: "ok", accepted: "ok", verified: "ok", published: "ok",
  pending: "warn", creating: "warn", quoted: "warn", submitted: "warn", requested: "warn", qc: "warn",
  in_production: "lime", shipped: "lime", open: "lime", saved: "lime", draft: "",
  expired: "danger", rejected: "danger", failed: "danger", cancelled: "danger", refunded: "danger", suspended: "danger", qc_failed: "danger",
}

export function StatePill({ state }: { state: unknown }) {
  const s = String(state || "-")
  return <Pill tone={STATE_TONE[s] ?? ""}>{stateLabel(s)}</Pill>
}

export function StatusSteps({ steps, compact = false }: { steps: StatusStep[]; compact?: boolean }) {
  return (
    <ol className={`m-status-steps${compact ? " m-status-steps-compact" : ""}`} aria-label="Tahapan status">
      {steps.map((step, idx) => (
        <li key={step.key} className="m-status-step" data-state={step.state}>
          <span className="m-status-dot" aria-hidden="true">
            {step.state === "done" ? "✓" : step.state === "error" ? "!" : idx + 1}
          </span>
          <div className="m-status-copy">
            <strong>{step.label}</strong>
            {step.desc && <span>{step.desc}</span>}
          </div>
        </li>
      ))}
    </ol>
  )
}

function subscribeLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange)
  return () => window.removeEventListener("popstate", onChange)
}

function getClientLoginHref() {
  return loginHref(`${window.location.pathname}${window.location.search}`)
}

function getServerLoginHref() {
  return loginHref("/merch")
}

export function useLoginHref() {
  return useSyncExternalStore(subscribeLocation, getClientLoginHref, getServerLoginHref)
}

export function NeedLogin({ title, text }: { title?: string; text?: string }) {
  const href = useLoginHref()
  const heading = title || text
  return (
    <div className="m-card m-card-lime m-stack" style={{ alignItems: "flex-start" }}>
      {heading && <div className="m-h3">{heading}</div>}
      <p className="m-small m-muted" style={{ margin: 0 }}>
        Masuk dulu supaya desain, tim, dan pesananmu tersimpan.
      </p>
      <div className="m-btn-row">
        <Link className="m-btn m-btn-primary" href={href}>Masuk</Link>
      </div>
    </div>
  )
}

export const LoginPrompt = NeedLogin

export function StateMessage({
  kind = "empty",
  title,
  message,
  actionHref,
  actionLabel,
}: {
  kind?: "empty" | "error"
  title?: string
  message: string
  actionHref?: string
  actionLabel?: string
}) {
  return (
    <div
      className={kind === "error" ? "m-card m-stack" : "m-empty m-stack"}
      style={{ alignItems: kind === "error" ? "flex-start" : "center" }}
    >
      {title && <div className="m-h3" style={{ margin: 0 }}>{title}</div>}
      {kind === "error" ? (
        <Alert kind="error">{message}</Alert>
      ) : (
        <p className="m-small m-muted" style={{ margin: 0 }}>{message}</p>
      )}
      {actionHref && actionLabel && (
        <div>
          <Link href={actionHref} className="m-btn m-btn-primary">{actionLabel}</Link>
        </div>
      )}
    </div>
  )
}

export function Alert({ kind = "info", children }: { kind?: "info" | "error" | "ok"; children: React.ReactNode }) {
  if (!children) return null
  return <div role={kind === "error" ? "alert" : "status"} className={`m-alert m-alert-${kind}`}>{children}</div>
}

export function useNotice() {
  const [notice, setNotice] = useState<{ kind: "info" | "error" | "ok"; text: string } | null>(null)
  const timer = useRef<number | null>(null)
  const show = useCallback((kind: "info" | "error" | "ok", text: string) => {
    setNotice({ kind, text })
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(null), 8000)
  }, [])
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])
  return { notice, show, clear: () => setNotice(null) }
}

export function NoticeView({ notice }: { notice: { kind: "info" | "error" | "ok"; text: string } | null }) {
  if (!notice) return null
  return <Alert kind={notice.kind}>{notice.text}</Alert>
}

export function randomKey(prefix = "k") {
  const arr = new Uint8Array(12)
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(arr)
  else for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256)
  return prefix + "_" + Array.from(arr).map(b => b.toString(16).padStart(2, "0")).join("")
}

/** Resize/convert a selected logo to a PNG data URL so uploads work for any allowed image. */
export async function fileToDataUrl(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ""))
    reader.onerror = () => reject(new Error("Gagal membaca berkas"))
    reader.readAsDataURL(file)
  })
}

export function SectionHead({ kicker, title, desc, action }: { kicker?: string; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="m-section-head">
      <div>
        {kicker && <div className="m-kicker">{kicker}</div>}
        {/^h[12]$/.test("h2") && <h2 className="m-h2" style={{ marginTop: 6 }}>{title}</h2>}
        {desc && <p>{desc}</p>}
      </div>
      {action}
    </div>
  )
}

export interface StepperChip {
  value: number
  label: string
  hint?: string
  disabled?: boolean
  active?: boolean
}

export function Stepper({
  id,
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
  disabled = false,
  ariaLabel,
  chips,
}: {
  id?: string
  value: number
  onChange: (next: number) => void
  min: number
  max: number
  step?: number
  format?: (n: number) => string
  disabled?: boolean
  ariaLabel: string
  chips?: StepperChip[]
}) {
  const safeVal = Number.isFinite(value) ? value : min
  const decDisabled = disabled || safeVal <= min
  const incDisabled = disabled || safeVal >= max
  const display = format ? format(safeVal) : String(safeVal)

  return (
    <div className="m-stepper-wrap" id={id}>
      <div className="m-stepper" role="group" aria-label={ariaLabel}>
        <button
          type="button"
          className="m-stepper-btn"
          aria-label={`Kurangi ${ariaLabel}`}
          disabled={decDisabled}
          onClick={() => onChange(stepValue(safeVal, -1, step, min, max))}
        >
          −
        </button>
        <output className="m-stepper-val" aria-live="polite">
          {display}
        </output>
        <button
          type="button"
          className="m-stepper-btn"
          aria-label={`Tambah ${ariaLabel}`}
          disabled={incDisabled}
          onClick={() => onChange(stepValue(safeVal, 1, step, min, max))}
        >
          +
        </button>
      </div>
      {chips && chips.length > 0 && (
        <div className="m-chip-row">
          {chips.map(c => {
            const isActive = c.active !== undefined ? c.active : safeVal === c.value
            const chipDisabled = disabled || c.disabled || c.value < min || c.value > max
            return (
              <button
                key={`${c.value}-${c.label}`}
                type="button"
                className={`m-choice${c.hint ? " m-chip-stack" : ""}`}
                data-active={isActive}
                aria-pressed={isActive}
                disabled={chipDisabled}
                onClick={() => onChange(Math.min(max, Math.max(min, c.value)))}
              >
                <span>{c.label}</span>
                {c.hint && <small>{c.hint}</small>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
