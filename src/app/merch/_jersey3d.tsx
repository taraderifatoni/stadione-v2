"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import type { ArtLayer } from "@/lib/merch/art/spec"
import { canRun3d, fits3d, isSlow, layerAt, startIn3d, type DeviceHints, type View3d } from "@/lib/merch/art/fit3d"
import type { Viewer3d } from "@/lib/merch/art/viewer3d"
import { lookToRender, type ArtImages, type JerseyLook } from "./_art"

const KEY = "merch-3d"
const EVENT = "merch-3d-change"
/** Dipakai bila peramban menolak menyimpan, misalnya di mode privat. */
let memory: View3d = null
function readPref(): View3d {
  try {
    const v = localStorage.getItem(KEY)
    if (v === "on" || v === "off" || v === "slow") return v
  } catch { /* lanjut ke ingatan halaman */ }
  return memory
}
function writePref(v: Exclude<View3d, null>) {
  memory = v
  try { localStorage.setItem(KEY, v) } catch { /* cukup berlaku di halaman ini */ }
  window.dispatchEvent(new Event(EVENT))
}
function watchPref(changed: () => void) {
  window.addEventListener(EVENT, changed)
  return () => window.removeEventListener(EVENT, changed)
}
function deviceHints(): DeviceHints {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return {
    webgl: typeof WebGL2RenderingContext !== "undefined",
    gunzip: typeof DecompressionStream !== "undefined",
    saveData: n.connection?.saveData, memory: n.deviceMemory, cores: n.hardwareConcurrency,
  }
}
const never = () => () => {}

/**
 * Menentukan apakah jersey tampil 3D. Di server jawabannya selalu tidak,
 * jadi gambar biasa tampil lebih dulu dan menjadi cadangan.
 */
export function useJersey3d(look: JerseyLook) {
  const pref = useSyncExternalStore(watchPref, readPref, () => null)
  const capable = useSyncExternalStore(never, () => canRun3d(deviceHints()), () => false)
  const start = useSyncExternalStore(watchPref, () => startIn3d(readPref(), deviceHints()), () => false)
  const [broken, setBroken] = useState(false)
  const available = capable && !broken && fits3d(look)
  const choose = useCallback((v: boolean) => writePref(v ? "on" : "off"), [])
  /** Perangkat berat diingat supaya kunjungan berikutnya langsung ke gambar biasa. */
  const giveUp = useCallback((why: "slow" | "error") => {
    if (why === "slow") writePref("slow")
    else setBroken(true)
  }, [])
  return { available, wanted: available && start, forced: pref === "on", choose, giveUp }
}

interface Props {
  look: JerseyLook
  images: ArtImages
  back: boolean
  /** Bertambah setiap tombol sisi ditekan, supaya jersey kembali lurus walau sisinya sama. */
  turnKey: number
  shorts: boolean
  forced: boolean
  editable: boolean
  selected: string | null
  onReady: (ready: boolean) => void
  onFail: (why: "slow" | "error") => void
  onBack: (back: boolean) => void
  onSelect: (id: string | null) => void
  onMove: (id: string, patch: Partial<ArtLayer>) => void
}

export function Jersey3d(props: Props) {
  const { look, images, back, turnKey, shorts, forced, editable, selected } = props
  const host = useRef<HTMLDivElement | null>(null)
  const viewer = useRef<Viewer3d | null>(null)
  const live = useRef(props)
  const [ready, setReady] = useState(false)
  useEffect(() => { live.current = props })

  useEffect(() => {
    const el = host.current
    if (!el) return
    const stop = new AbortController()
    ;(async () => {
      try {
        const [lib, render] = await Promise.all([import("@/lib/merch/art/viewer3d"), import("@/lib/merch/art/render")])
        await render.ensureFonts()
        if (stop.signal.aborted) return
        const v = await lib.createViewer(el, {
          signal: stop.signal, strict: !forced,
          onLost: () => live.current.onFail("error"),
          onTurn: b => live.current.onBack(b),
        })
        if (stop.signal.aborted) { v.dispose(); return }
        viewer.current = v
        const p = live.current
        v.shorts(p.shorts)
        v.face(p.back, false)
        v.paint(lookToRender(p.look, p.images, false, 1), p.editable ? p.selected : null)
        const slow = isSlow(v.measure())
        if (slow && !forced) { live.current.onFail("slow"); return }
        setReady(true)
        live.current.onReady(true)
      } catch {
        if (!stop.signal.aborted) live.current.onFail("error")
      }
    })()
    return () => {
      stop.abort()
      viewer.current?.dispose()
      viewer.current = null
      setReady(false)
      live.current.onReady(false)
    }
  }, [forced])

  useEffect(() => {
    if (ready) viewer.current?.paint(lookToRender(look, images, false, 1), editable ? selected : null)
  }, [ready, look, images, editable, selected])
  useEffect(() => { viewer.current?.shorts(shorts) }, [shorts, ready])

  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const lastKey = useRef(turnKey)
  useEffect(() => {
    const v = viewer.current
    if (!v) return
    const pressed = lastKey.current !== turnKey
    lastKey.current = turnKey
    // Sisi yang berubah karena diputar dengan jari tidak perlu diluruskan.
    if (pressed || v.isBack() !== back) v.face(back, !still())
  }, [back, turnKey])

  // Lapisan yang tersentuh digeser di atas kain; selain itu geseran memutar jersey.
  useEffect(() => {
    const el = host.current
    if (!el || !ready) return
    type Grab = { id: number; x: number; y: number; vx: number; at: number; moved: boolean; touch: boolean; layer: { id: string; side: string; dx: number; dy: number } | null }
    let grab: Grab | null = null
    const layerUnder = (x: number, y: number) => {
      const p = live.current
      if (!p.editable || !p.look.art.layers.length) return null
      const at = viewer.current?.pick(x, y)
      const l = at && layerAt(p.look.art.layers, at.side, at.x, at.y)
      return l && at ? { id: l.id, side: at.side, dx: l.x - at.x, dy: l.y - at.y } : null
    }
    const down = (e: PointerEvent) => {
      if (grab || e.button) return
      const layer = layerUnder(e.clientX, e.clientY)
      grab = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: 0, at: e.timeStamp, moved: false, touch: e.pointerType === "touch", layer }
      if (layer) live.current.onSelect(layer.id)
      el.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!grab || grab.id !== e.pointerId) return
      const dx = e.clientX - grab.x, dy = e.clientY - grab.y
      if (!grab.moved && Math.hypot(dx, dy) < 4) return
      grab.moved = true
      if (grab.layer) {
        const at = viewer.current?.pick(e.clientX, e.clientY)
        if (!at || at.side !== grab.layer.side) return
        const x = at.x + grab.layer.dx
        // Menempel ke garis tengah supaya mudah lurus.
        live.current.onMove(grab.layer.id, { x: Math.abs(x - 200) < 5 ? 200 : x, y: at.y + grab.layer.dy })
        return
      }
      viewer.current?.rotate(dx, grab.touch ? 0 : dy)
      grab.vx = dx
      grab.at = e.timeStamp
      grab.x = e.clientX
      grab.y = e.clientY
    }
    const up = (e: PointerEvent) => {
      if (!grab || grab.id !== e.pointerId) return
      const g = grab
      grab = null
      if (g.layer) return
      if (!g.moved) { if (e.type === "pointerup") live.current.onSelect(null) }
      else viewer.current?.release(still() || e.timeStamp - g.at > 60 ? 0 : g.vx)
    }
    // Halaman tetap bisa digulir dari atas jersey, kecuali saat jari memegang lapisan.
    const touch = (e: TouchEvent) => {
      const t = e.touches[0]
      if (e.touches.length === 1 && layerUnder(t.clientX, t.clientY)) e.preventDefault()
    }
    el.addEventListener("pointerdown", down)
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", up)
    el.addEventListener("touchstart", touch, { passive: false })
    return () => {
      el.removeEventListener("pointerdown", down)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", up)
      el.removeEventListener("pointercancel", up)
      el.removeEventListener("touchstart", touch)
    }
  }, [ready])

  return (
    <div ref={host} className="st-3d" data-ready={ready} role="img" tabIndex={ready ? 0 : -1} aria-hidden={!ready}
      aria-label={`Jersey 3D ${back ? "tampak belakang" : "tampak depan"}. Geser atau tekan panah kiri dan kanan untuk memutar.`}
      onKeyDown={e => {
        const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]
        if (!d) return
        e.preventDefault()
        viewer.current?.rotate(d, 0)
      }} />
  )
}
