"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import type { KitScene, Bottom, Outer } from "@/lib/merch/mannequin3d"
import type { KitSpec } from "@/lib/merch/svg"
import { KitPreview } from "./_ui"

const BOTTOMS: Array<{ key: Bottom; label: string }> = [
  { key: "shorts", label: "Celana pendek" },
  { key: "jogger", label: "Jogger" },
  { key: "none", label: "Jersey saja" },
]
const OUTERS: Array<{ key: Outer; label: string }> = [
  { key: "none", label: "Tanpa luaran" },
  { key: "hoodie", label: "Hoodie" },
  { key: "jacket", label: "Jaket" },
]
const VIEWS = [
  { label: "Depan", deg: 0 },
  { label: "Samping", deg: 90 },
  { label: "Belakang", deg: 180 },
]

/**
 * Manekin 3D sungguhan memakai jersey dan celana satu setel. Dimuat belakangan (three.js baru diunduh saat
 * komponen terlihat), memakai gambar diam selama memuat atau bila perangkat tidak mendukung WebGL, berputar
 * pelan, bisa digeser/diputar dengan panah, dan tidak berputar sendiri bila pengguna memilih gerak minimal.
 */
export function Kit3D({
  spec, bottom: bottomProp = "shorts", outer: outerProp = "none", className = "", showControls = true, still,
}: {
  spec: KitSpec
  bottom?: Bottom
  outer?: Outer
  className?: string
  showControls?: boolean
  /** Fixed angle in degrees, no autoplay (used for stills and previews). */
  still?: number
}) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<KitScene | null>(null)
  const angle = useRef(still ?? 28)
  const drag = useRef<{ x: number; a: number; v: number; last: number } | null>(null)
  const visible = useRef(false)
  const dirty = useRef(true)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [bottom, setBottom] = useState<Bottom>(bottomProp)
  const [outer, setOuter] = useState<Outer>(outerProp)
  const isWear = spec.product !== "Topi" && spec.product !== "Tote bag"
  const [wanted, setWanted] = useState(false)
  const specKey = JSON.stringify(spec)

  useEffect(() => setBottom(bottomProp), [bottomProp])

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])

  // Only start loading three.js once the viewer scrolls into view.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const io = new IntersectionObserver(es => {
      visible.current = es.some(e => e.isIntersecting)
      if (visible.current) { setWanted(true); dirty.current = true }
    }, { rootMargin: "200px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!wanted || !host.current) return
    let dead = false
    let ro: ResizeObserver | null = null
    let raf = 0
    const el = host.current
    ;(async () => {
      try {
        const probe = document.createElement("canvas")
        if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) throw new Error("no webgl")
        const mod = await import("@/lib/merch/mannequin3d")
        const lowPower = window.matchMedia("(max-width: 720px)").matches
        const sc = await mod.createKitScene(el, JSON.parse(specKey), bottom, { lowPower })
        if (dead) { sc.dispose(); return }
        sceneRef.current = sc
        sc.setAngle(angle.current)
        setReady(true)
        ro = new ResizeObserver(() => { sc.resize(); dirty.current = true })
        ro.observe(el)
        let prev = performance.now()
        const tick = (t: number) => {
          raf = requestAnimationFrame(tick)
          const dt = Math.min(0.05, (t - prev) / 1000)
          prev = t
          if (!visible.current || document.hidden) return
          if (drag.current) { dirty.current = true }
          else if (still === undefined && !reducedRef.current) {
            if (Math.abs(inertia.current) > 1) { angle.current += inertia.current * dt; inertia.current *= 0.93 }
            else angle.current += 20 * dt // 360° dalam 18 detik
            dirty.current = true
          }
          if (!dirty.current) return
          dirty.current = false
          sc.setAngle(angle.current)
          sc.render()
        }
        raf = requestAnimationFrame(tick)
      } catch {
        if (!dead) setFailed(true)
      }
    })()
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      ro?.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])

  const reducedRef = useRef(false)
  const inertia = useRef(0)
  useEffect(() => { reducedRef.current = reduced; dirty.current = true }, [reduced])

  // Re-dress the mannequin when the Studio design changes.
  useEffect(() => {
    const sc = sceneRef.current
    if (!sc || !ready) return
    let dead = false
    sc.setSpec(JSON.parse(specKey), bottom, outer).then(() => { if (!dead) dirty.current = true }).catch(() => {})
    return () => { dead = true }
  }, [specKey, bottom, outer, ready])

  useEffect(() => {
    if (still === undefined) return
    ;(window as unknown as { __kitAngle?: (d: number) => void }).__kitAngle = d => { angle.current = d; dirty.current = true }
  }, [still])

  const turnTo = useCallback((deg: number) => { angle.current = deg; inertia.current = 0; dirty.current = true }, [])

  if (failed) return <KitPreview spec={spec} className={className} />

  return (
    <div className={"kit3d " + className}>
      <div
        ref={host}
        className="kit3d-stage"
        role="img"
        tabIndex={0}
        aria-label={`Manekin 3D memakai jersey ${spec.product || ""} dan celana. Geser untuk memutar, atau tekan panah kiri dan kanan.`}
        onPointerDown={e => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, a: angle.current, v: 0, last: performance.now() }
          inertia.current = 0
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          const now = performance.now()
          const next = d.a + (e.clientX - d.x) * 0.55
          d.v = ((next - angle.current) / Math.max(1, now - d.last)) * 1000
          d.last = now
          angle.current = next
          dirty.current = true
        }}
        onPointerUp={() => { if (drag.current) inertia.current = Math.max(-260, Math.min(260, drag.current.v)); drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft") turnTo(angle.current - 20)
          if (e.key === "ArrowRight") turnTo(angle.current + 20)
        }}
      >
        {!ready && <div className="kit3d-poster" aria-hidden="true"><KitPreview spec={spec} /></div>}
      </div>
      {showControls && (
        <div className="kit3d-bar">
          <div className="kit3d-seg" role="group" aria-label="Sudut pandang">
            {VIEWS.map(v => <button key={v.label} type="button" className="m-btn m-btn-sm" onClick={() => turnTo(v.deg)}>{v.label}</button>)}
          </div>
          {isWear && (
          <div className="kit3d-seg" role="group" aria-label="Luaran">
            {OUTERS.map(o => (
              <button key={o.key} type="button" aria-pressed={outer === o.key} className={"m-btn m-btn-sm" + (outer === o.key ? " on" : "")} onClick={() => setOuter(o.key)}>
                {o.label}
              </button>
            ))}
          </div>
          )}
          {isWear && (
          <div className="kit3d-seg" role="group" aria-label="Bawahan">
            {BOTTOMS.map(b => (
              <button key={b.key} type="button" aria-pressed={bottom === b.key} className={"m-btn m-btn-sm" + (bottom === b.key ? " on" : "")} onClick={() => setBottom(b.key)}>
                {b.label}
              </button>
            ))}
          </div>
          )}
        </div>
      )}
    </div>
  )
}
