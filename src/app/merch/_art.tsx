"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { artAssetIds, artShape, type ArtSpec } from "@/lib/merch/art/spec"
import type { RenderInput } from "@/lib/merch/art/render"
import type { KitSpec } from "@/lib/merch/svg"

type Img = HTMLImageElement
/** Gambar per id aset: `false` berarti gagal dimuat atau tidak boleh dilihat akun ini. */
export type ArtImages = Record<string, Img | false>

const imageCache = new Map<string, Promise<Img | false>>()
export function loadImage(url: string): Promise<Img | false> {
  let hit = imageCache.get(url)
  if (!hit) {
    hit = new Promise(resolve => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => { imageCache.delete(url); resolve(false) }
      img.src = url
    })
    imageCache.set(url, hit)
  }
  return hit
}
export const assetUrl = (id: string) => `/api/merch/assets/${id}`

export interface JerseyLook {
  product: string
  colors: string[]
  collar: string
  sleeve: string
  font: number
  name: string
  number: string
  position: number
  logoId: string | null
  art: ArtSpec
}

export function lookToRender(look: JerseyLook, images: ArtImages, back: boolean, scale: number): RenderInput {
  const { art } = look
  const ready: Record<string, Img> = {}
  for (const [id, img] of Object.entries(images)) if (img) ready[id] = img
  return {
    design: art.design,
    baseImage: art.base ? ready[art.base] || null : null,
    colors: look.colors,
    parts: art.parts,
    shape: artShape(look.product, look.sleeve),
    collar: look.collar,
    back,
    team: art.team,
    name: look.name,
    number: look.number,
    font: look.font,
    crest: art.crest,
    logo: look.logoId ? ready[look.logoId] || null : null,
    logoPosition: look.position,
    layers: art.layers,
    images: ready,
    scale,
  }
}

/** Kanvas jersey. Penggambar dimuat terpisah supaya halaman lain tetap ringan. */
export function JerseyCanvas({ look, images, back = false, scale = 2, className = "" }: {
  look: JerseyLook
  images: ArtImages
  back?: boolean
  scale?: number
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  useEffect(() => {
    let cancelled = false
    let frame = 0
    ;(async () => {
      try {
        const render = await import("@/lib/merch/art/render")
        await render.ensureFonts()
        if (cancelled) return
        frame = requestAnimationFrame(() => {
          if (!ref.current) return
          render.renderJersey(ref.current, lookToRender(look, images, back, scale))
          setState("ready")
        })
      } catch {
        if (!cancelled) setState("error")
      }
    })()
    return () => { cancelled = true; cancelAnimationFrame(frame) }
  }, [look, images, back, scale])
  return (
    <div className={`art-canvas ${className}`} data-state={state}>
      <canvas ref={ref} role="img" aria-label={`Pratinjau jersey ${back ? "tampak belakang" : "tampak depan"}`} />
      {state === "error" && <span className="art-canvas-note">Pratinjau belum bisa dimuat. Muat ulang halaman ini.</span>}
    </div>
  )
}

const LOGO_URL = /^\/api\/merch\/assets\/([0-9a-f-]{36})$/i

/** Pratinjau desain tersimpan; baru digambar saat mendekati layar. */
export function ArtPreview({ spec, back = false, className = "" }: { spec: KitSpec; back?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [images, setImages] = useState<ArtImages>({})
  const art = spec.art as ArtSpec
  const logoId = LOGO_URL.exec(spec.logo || "")?.[1] || null
  const key = JSON.stringify([spec, logoId])
  const look = useMemo<JerseyLook>(() => ({
    product: spec.product, colors: spec.colors, collar: spec.collar || "Bulat", sleeve: spec.sleeve || "Pendek",
    font: spec.font || 0, name: spec.name || "", number: spec.number || "", position: spec.position || 0, logoId, art,
  }), [key]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setVisible(true); io.disconnect() }
    }, { rootMargin: "300px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    const ids = [...artAssetIds(look.art), ...(look.logoId ? [look.logoId] : [])]
    if (!ids.length) return
    let cancelled = false
    Promise.all(ids.map(async id => [id, await loadImage(assetUrl(id))] as const))
      .then(list => { if (!cancelled) setImages(Object.fromEntries(list)) })
    return () => { cancelled = true }
  }, [visible, look])

  return (
    <div ref={box} className={`kit-wrap ${className}`}>
      {visible ? <JerseyCanvas look={look} images={images} back={back} scale={1.5} /> : <div className="art-canvas" aria-hidden="true" />}
    </div>
  )
}
