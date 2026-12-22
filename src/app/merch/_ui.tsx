"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { drawKit, type KitSpec } from "@/lib/merch/svg"
import { PALETTES, PRODUCT_BASE_IDR, type Product } from "@/lib/merch/catalog"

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
    return { ok: false, status: 0, data: { ok: false, error: "Tidak dapat terhubung ke server" } as any }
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

export function fmtIdr(n: unknown): string {
  const v = Number(n)
  if (!Number.isFinite(v)) return "-"
  return "Rp " + Math.round(v).toLocaleString("id-ID")
}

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

const STATE_LABEL: Record<string, string> = {
  paid: "Lunas", processed: "Diproses", approved: "Disetujui", delivered: "Terkirim", accepted: "Diterima", verified: "Terverifikasi", published: "Tayang",
  pending: "Menunggu", creating: "Disiapkan", quoted: "Sudah ditawar", submitted: "Diajukan", requested: "Diminta", qc: "Cek kualitas",
  in_production: "Diproduksi", shipped: "Dikirim", open: "Terbuka", saved: "Tersimpan", draft: "Draf",
  expired: "Kedaluwarsa", rejected: "Ditolak", failed: "Gagal", cancelled: "Dibatalkan", refunded: "Dikembalikan", suspended: "Ditangguhkan", qc_failed: "Gagal cek kualitas",
}

export function StatePill({ state }: { state: unknown }) {
  const s = String(state || "-")
  return <Pill tone={STATE_TONE[s] ?? ""}>{STATE_LABEL[s] ?? s}</Pill>
}

export function LoginPrompt({ text = "Masuk untuk melanjutkan" }: { text?: string }) {
  return (
    <div className="m-card m-card-lime m-stack" style={{ alignItems: "flex-start" }}>
      <div className="m-h3">{text}</div>
      <p className="m-small m-muted" style={{ margin: 0 }}>
        Gunakan akun Stadione yang sudah terverifikasi. Setelah masuk lewat halaman login, Anda akan diarahkan kembali ke Merch.
      </p>
      <div className="m-btn-row">
        <Link className="m-btn m-btn-primary" href="/login?redirect=/merch">Masuk ke Stadione</Link>
        <Link className="m-btn" href="/auth/callback?redirect=/merch">Masuk dengan Google</Link>
      </div>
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

/**
 * Jersey berputar 360°: sisi depan dan belakang digambar sekali, lalu diputar di GPU (transform saja).
 * Berputar pelan sendiri, bisa digeser jari/mouse atau tombol panah, berhenti kalau pengguna memilih gerak minimal.
 */
export function KitTurntable({ spec, className = "" }: { spec: KitSpec; className?: string }) {
  const [mounted, setMounted] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [showBack, setShowBack] = useState(false)
  const rot = useRef<HTMLDivElement>(null)
  const angle = useRef(0)
  const drag = useRef<{ x: number; a: number; v: number; last: number } | null>(null)
  const hold = useRef(false)

  useEffect(() => {
    setMounted(true)
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])

  const apply = useCallback(() => {
    if (rot.current) rot.current.style.transform = `rotateY(${angle.current}deg)`
  }, [])

  useEffect(() => {
    if (!mounted) return
    if (reduced) { angle.current = showBack ? 180 : 0; apply(); return }
    let raf = 0
    let prev = performance.now()
    let inertia = 0
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000)
      prev = t
      if (!drag.current && !hold.current) {
        if (Math.abs(inertia) > 1) { angle.current += inertia * dt; inertia *= 0.94 }
        else angle.current += 24 * dt // 360° dalam 15 detik
      } else if (drag.current) inertia = drag.current.v
      angle.current = ((angle.current % 360) + 360) % 360
      apply()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mounted, reduced, showBack, apply])

  if (!mounted) return <div className={"kit-ph " + className} aria-hidden="true" />

  const front = drawKit(spec, false)
  const back = drawKit(spec, true)
  const face: React.CSSProperties = { position: "absolute", inset: 0, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }

  return (
    <div className={"kit-turn " + className}>
      <div
        className="kit-turn-stage"
        role="img"
        tabIndex={0}
        aria-label={`Jersey ${spec.product || ""} berputar 360 derajat. Geser atau tekan panah kiri dan kanan untuk memutar.`}
        onPointerDown={e => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, a: angle.current, v: 0, last: performance.now() }
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          const now = performance.now()
          const next = d.a + (e.clientX - d.x) * 0.6
          d.v = ((next - angle.current) / Math.max(1, now - d.last)) * 1000
          d.last = now
          angle.current = next
          apply()
        }}
        onPointerUp={() => { drag.current = drag.current && { ...drag.current, v: Math.max(-240, Math.min(240, drag.current.v)) }; window.setTimeout(() => { drag.current = null }, 0) }}
        onPointerCancel={() => { drag.current = null }}
        onMouseEnter={() => { hold.current = false }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft") { angle.current -= 20; apply() }
          if (e.key === "ArrowRight") { angle.current += 20; apply() }
        }}
        style={{ touchAction: "pan-y" }}
      >
        <div ref={rot} className="kit-turn-rot">
          <div style={face} dangerouslySetInnerHTML={{ __html: front }} />
          <div style={{ ...face, transform: "rotateY(180deg)" }} dangerouslySetInnerHTML={{ __html: back }} />
        </div>
        <div className="kit-turn-shadow" aria-hidden="true" />
      </div>
      {reduced && (
        <button type="button" className="m-btn m-btn-sm" onClick={() => setShowBack(v => !v)}>
          {showBack ? "Lihat depan" : "Lihat belakang"}
        </button>
      )}
    </div>
  )
}
