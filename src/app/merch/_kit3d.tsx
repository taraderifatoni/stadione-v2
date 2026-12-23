"use client"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import type { KitScene, Bottom, Outer } from "@/lib/merch/mannequin3d"
import type { KitSpec } from "@/lib/merch/svg"
import { KitPreview } from "./_ui"

const BOTTOMS: Array<{ key: Bottom; label: string }> = [
  { key: "shorts", label: "Celana pendek" },
  { key: "jogger", label: "Jogger" },
  { key: "none", label: "Atasan saja" },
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

function subscribeReducedMotion(onChange: () => void) {
  if (typeof window === "undefined") return () => {}
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

function getReducedMotion() {
  if (typeof window === "undefined") return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function getServerReducedMotion() {
  return false
}

/**
 * Manekin 3D sungguhan memakai jersey dan celana satu setel. Dimuat belakangan (three.js baru diunduh saat
 * komponen terlihat), memakai poster 2D diam selama memuat atau bila perangkat tidak mendukung WebGL, berputar
 * pelan, halus saat digeser sentuh (tanpa mengganggu scroll vertikal halaman), dan menghormati prefers-reduced-motion.
 */
export function Kit3D({
  spec,
  bottom: bottomProp = "shorts",
  outer: outerProp = "none",
  onBottomChange,
  onOuterChange,
  className = "",
  showControls = true,
  showBottomControls = true,
  still,
}: {
  spec: KitSpec
  bottom?: Bottom
  outer?: Outer
  onBottomChange?: (bottom: Bottom) => void
  onOuterChange?: (outer: Outer) => void
  className?: string
  showControls?: boolean
  showBottomControls?: boolean
  /** Fixed angle in degrees, no autoplay (used for stills and previews). */
  still?: number
}) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<KitScene | null>(null)
  const angleRef = useRef(still ?? 28)
  const inertiaRef = useRef(0)
  const reducedRef = useRef(false)
  const visibleRef = useRef(false)
  const dirtyRef = useRef(true)
  const dragRef = useRef<{
    x: number
    y: number
    a: number
    v: number
    last: number
    pointerId: number
    locked: boolean
  } | null>(null)

  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [wanted, setWanted] = useState(false)
  const [bottomOverride, setBottomOverride] = useState<{ prop: Bottom; value: Bottom } | null>(null)
  const [outerOverride, setOuterOverride] = useState<{ prop: Outer; value: Outer } | null>(null)

  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getServerReducedMotion)
  const bottom = bottomOverride && bottomOverride.prop === bottomProp ? bottomOverride.value : bottomProp
  const outer = outerOverride && outerOverride.prop === outerProp ? outerOverride.value : outerProp
  const isWear = spec.product !== "Topi" && spec.product !== "Tote bag"
  const specKey = JSON.stringify(spec)

  useEffect(() => {
    reducedRef.current = reduced
    dirtyRef.current = true
  }, [reduced])

  // Only start loading three.js once the viewer scrolls into view (lazy).
  useEffect(() => {
    const el = host.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") {
      const id = window.setTimeout(() => {
        visibleRef.current = true
        setWanted(true)
        dirtyRef.current = true
      }, 0)
      return () => window.clearTimeout(id)
    }
    const io = new IntersectionObserver(
      es => {
        visibleRef.current = es.some(e => e.isIntersecting)
        if (visibleRef.current) {
          setWanted(true)
          dirtyRef.current = true
        }
      },
      { rootMargin: "200px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!wanted || !host.current) return
    let dead = false
    let ro: ResizeObserver | null = null
    let raf = 0
    let contextLostHandler: ((ev: Event) => void) | null = null
    let mountedCanvas: HTMLCanvasElement | null = null
    const el = host.current
    ;(async () => {
      try {
        const probe = document.createElement("canvas")
        if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) throw new Error("no webgl")
        const mod = await import("@/lib/merch/mannequin3d")
        const lowPower = window.matchMedia("(max-width: 768px)").matches
        const sc = await mod.createKitScene(el, JSON.parse(specKey), bottom, { lowPower })
        if (dead) {
          sc.dispose()
          return
        }
        sceneRef.current = sc
        mountedCanvas = sc.canvas
        contextLostHandler = (ev: Event) => {
          ev.preventDefault()
          if (!dead) setFailed(true)
        }
        mountedCanvas.addEventListener("webglcontextlost", contextLostHandler)
        sc.setAngle(angleRef.current)
        sc.render()
        setReady(true)
        ro = new ResizeObserver(() => {
          sc.resize()
          dirtyRef.current = true
        })
        ro.observe(el)
        let prev = performance.now()
        const tick = (t: number) => {
          raf = requestAnimationFrame(tick)
          const dt = Math.min(0.05, (t - prev) / 1000)
          prev = t
          if (!visibleRef.current || document.hidden) return
          if (dragRef.current?.locked) {
            dirtyRef.current = true
          } else if (still === undefined && !reducedRef.current) {
            if (Math.abs(inertiaRef.current) > 1) {
              angleRef.current += inertiaRef.current * dt
              inertiaRef.current *= Math.pow(0.92, dt * 60)
            } else {
              angleRef.current += 20 * dt // 360° dalam 18 detik
            }
            dirtyRef.current = true
          }
          if (!dirtyRef.current) return
          dirtyRef.current = false
          sc.setAngle(angleRef.current)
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
      if (mountedCanvas && contextLostHandler) {
        mountedCanvas.removeEventListener("webglcontextlost", contextLostHandler)
      }
      sceneRef.current?.dispose()
      sceneRef.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])

  // Re-dress the mannequin when the Studio design or look selection changes.
  useEffect(() => {
    const sc = sceneRef.current
    if (!sc || !ready) return
    let dead = false
    sc.setSpec(JSON.parse(specKey), bottom, outer)
      .then(() => {
        if (!dead) dirtyRef.current = true
      })
      .catch(() => {})
    return () => {
      dead = true
    }
  }, [specKey, bottom, outer, ready])

  useEffect(() => {
    if (still === undefined) return
    ;(window as unknown as { __kitAngle?: (d: number) => void }).__kitAngle = d => {
      angleRef.current = d
      dirtyRef.current = true
    }
  }, [still])

  const turnTo = useCallback((deg: number) => {
    angleRef.current = deg
    inertiaRef.current = 0
    dirtyRef.current = true
  }, [])

  const pickBottom = (next: Bottom) => {
    setBottomOverride({ prop: bottomProp, value: next })
    onBottomChange?.(next)
  }

  const pickOuter = (next: Outer) => {
    setOuterOverride({ prop: outerProp, value: next })
    onOuterChange?.(next)
  }

  if (failed) {
    return (
      <div className={"kit3d kit3d-fallback " + className}>
        <div className="kit3d-stage kit3d-stage-fallback">
          <div className="kit3d-poster kit3d-poster-static">
            <KitPreview spec={spec} />
          </div>
        </div>
        <p className="kit3d-fallback-note" role="status">
          Tampilan 3D belum tersedia di perangkat ini. Menampilkan pratinjau 2D.
        </p>
      </div>
    )
  }

  return (
    <div className={"kit3d " + className}>
      <div
        ref={host}
        className="kit3d-stage"
        role="img"
        tabIndex={0}
        aria-label={`Manekin 3D memakai ${spec.product || "jersey"}. Geser ke kiri atau kanan untuk memutar, atau tekan panah kiri dan kanan.`}
        onPointerDown={e => {
          if (e.button !== 0 && e.pointerType === "mouse") return
          const isTouch = e.pointerType === "touch"
          if (!isTouch) {
            try {
              ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
            } catch {
              /* ignore */
            }
          }
          dragRef.current = {
            x: e.clientX,
            y: e.clientY,
            a: angleRef.current,
            v: 0,
            last: performance.now(),
            pointerId: e.pointerId,
            locked: !isTouch,
          }
          inertiaRef.current = 0
        }}
        onPointerMove={e => {
          const d = dragRef.current
          if (!d || d.pointerId !== e.pointerId) return
          if (!d.locked) {
            const dx = Math.abs(e.clientX - d.x)
            const dy = Math.abs(e.clientY - d.y)
            if (dx < 6 && dy < 6) return
            if (dy >= dx) {
              // Vertical scroll gesture: release immediately so page scrolls naturally.
              dragRef.current = null
              return
            }
            d.locked = true
            d.x = e.clientX
            d.a = angleRef.current
            d.last = performance.now()
            try {
              ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
            } catch {
              /* ignore */
            }
          }
          const now = performance.now()
          const next = d.a + (e.clientX - d.x) * 0.58
          const dtMs = Math.max(8, now - d.last)
          const instV = ((next - angleRef.current) / dtMs) * 1000
          d.v = d.v * 0.45 + instV * 0.55
          d.last = now
          angleRef.current = next
          dirtyRef.current = true
        }}
        onPointerUp={e => {
          const d = dragRef.current
          if (d && d.pointerId === e.pointerId) {
            if (d.locked && performance.now() - d.last < 120) {
              inertiaRef.current = Math.max(-260, Math.min(260, d.v))
            }
            try {
              if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
                ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
              }
            } catch {
              /* ignore */
            }
            dragRef.current = null
          }
        }}
        onPointerCancel={e => {
          const d = dragRef.current
          if (d && d.pointerId === e.pointerId) {
            dragRef.current = null
          }
        }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft") {
            e.preventDefault()
            turnTo(angleRef.current - 20)
          }
          if (e.key === "ArrowRight") {
            e.preventDefault()
            turnTo(angleRef.current + 20)
          }
        }}
      >
        <div className={`kit3d-poster${ready ? " is-ready" : ""}`} aria-hidden="true">
          <KitPreview spec={spec} />
          {wanted && !ready && <span className="kit3d-loading-pill">Memuat 3D…</span>}
        </div>
      </div>
      {showControls && (
        <div className="kit3d-bar">
          <div className="kit3d-seg" role="group" aria-label="Sudut pandang">
            {VIEWS.map(v => (
              <button key={v.label} type="button" className="m-btn m-btn-sm" onClick={() => turnTo(v.deg)}>
                {v.label}
              </button>
            ))}
          </div>
          {isWear && (
            <div className="kit3d-seg" role="group" aria-label="Luaran">
              {OUTERS.map(o => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={outer === o.key}
                  className={"m-btn m-btn-sm" + (outer === o.key ? " on" : "")}
                  onClick={() => pickOuter(o.key)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          {isWear && showBottomControls && (
            <div className="kit3d-seg" role="group" aria-label="Bawahan">
              {BOTTOMS.map(b => (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={bottom === b.key}
                  className={"m-btn m-btn-sm" + (bottom === b.key ? " on" : "")}
                  onClick={() => pickBottom(b.key)}
                >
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
