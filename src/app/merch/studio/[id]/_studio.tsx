"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { estimateUnitIdr } from "@/lib/merch/catalog"
import { loginHref } from "@/lib/merch/login-redirect"
import { artAssetIds, type ArtLayer } from "@/lib/merch/art/spec"
import { clearDraft, readDraft, writeDraft } from "@/lib/merch/art/draft"
import {
  designPayload, initialState, patchLayer, replaceAssetIds, stateFromDesign, studioQty, studioRoster,
  STUDIO_STEPS, withSavedOrder, type SavedOrderFields, type StudioState, type StudioStep,
} from "@/lib/merch/art/studio-state"
import { zoneForDestination } from "@/lib/merch/shipping-zone"
import { api, fileToDataUrl, fmtIdr, NoticeView, postJson, useMe, useNotice } from "../../_ui"
import { assetUrl, JerseyCanvas, loadImage, type ArtImages, type JerseyLook } from "../../_art"
import { Jersey3d, useJersey3d } from "../../_jersey3d"
import { layerHalf } from "@/lib/merch/art/fit3d"
import { DesignStep } from "./_design-step"
import { ShippingStep, useVendorOptions } from "./_order-step"
import { priceOf } from "./_partner-choice"
import { localPrice } from "./_price-choice"
import { MIN_ORDER_QTY } from "@/lib/merch/partner-rules"
import { SizeStep } from "./_roster-step"
import { checkPlayers } from "@/lib/merch/roster-import"

export type Update = (fn: (s: StudioState) => StudioState) => void

const MAX_FILE = 5 * 1024 * 1024
const MIMES = ["image/png", "image/jpeg", "image/webp"]

/** Id sementara untuk gambar yang belum diunggah; bentuknya UUID supaya lolos validasi spesifikasi. */
function localId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const usedIds = (s: StudioState) => [...artAssetIds(s.art), ...(s.logoId ? [s.logoId] : [])]

export function Studio({ initialDesign, initialProduct, resume = false, saved, savedOrder }: {
  initialDesign?: string | null
  initialProduct?: string | null
  resume?: boolean
  saved?: any
  savedOrder?: SavedOrderFields | null
}) {
  const router = useRouter()
  const { me, loading: meLoading } = useMe()
  const { notice, show, clear } = useNotice()
  const [state, setState] = useState<StudioState>(() =>
    saved ? withSavedOrder(stateFromDesign(saved), savedOrder) : initialState({ design: initialDesign, product: initialProduct }))
  const [designId, setDesignId] = useState<string | null>(saved?.id || null)
  const [step, setStep] = useState<StudioStep>("desain")
  const [back, setBack] = useState(false)
  const [turnKey, setTurnKey] = useState(0)
  const [shorts, setShorts] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const [images, setImages] = useState<ArtImages>({})
  const files = useRef<Record<string, Blob>>({})
  const [ready, setReady] = useState(!!saved)
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const touched = useRef(false)
  // null selama belum diketahui. Selain jawaban "buka" dari server, studio menganggap pemesanan masih tutup.
  const [ordersOpen, setOrdersOpen] = useState<boolean | null>(null)
  const [joined, setJoined] = useState(false)
  useEffect(() => {
    let cancelled = false
    api("/api/merch/waitlist").then(r => { if (!cancelled) setOrdersOpen(r.ok && r.data.open === true) })
    return () => { cancelled = true }
  }, [])

  const update = useCallback<Update>(fn => { touched.current = true; setError(""); setJoined(false); setState(fn) }, [])

  const addFile = useCallback(async (id: string, blob: Blob) => {
    files.current[id] = blob
    const img = await loadImage(URL.createObjectURL(blob))
    setImages(m => ({ ...m, [id]: img }))
    return img
  }, [])

  // Lanjutkan draf di perangkat. Pilihan desain dari halaman koleksi tetap menang, kecuali kembali dari halaman masuk.
  useEffect(() => {
    if (saved) return
    let cancelled = false
    ;(async () => {
      const draft = resume || (!initialDesign && !initialProduct) ? await readDraft<{ studio: StudioState; step: StudioStep; designId: string | null }>() : null
      if (cancelled) return
      if (draft?.state?.studio?.art) {
        setState(draft.state.studio)
        setDesignId(draft.state.designId || null)
        if (resume) setStep(draft.state.step || "desain")
        await Promise.all(Object.entries(draft.files || {}).map(([id, blob]) => addFile(id, blob)))
        if (!resume) show("info", "Desain terakhirmu dibuka lagi.")
      }
      if (!cancelled) setReady(true)
    })()
    return () => { cancelled = true }
  }, [saved, resume, initialDesign, initialProduct, addFile, show])

  // Simpan draf setelah jeda singkat.
  const persist = useCallback((next: StudioState, at: StudioStep, id: string | null) => {
    const keep = Object.fromEntries(Object.entries(files.current).filter(([k]) => usedIds(next).includes(k)))
    return writeDraft({ studio: next, step: at, designId: id }, keep)
  }, [])
  useEffect(() => {
    if (!ready || !touched.current) return
    const t = window.setTimeout(() => { void persist(state, step, designId) }, 600)
    return () => window.clearTimeout(t)
  }, [ready, state, step, designId, persist])

  // Muat gambar yang sudah tersimpan di akun.
  const idKey = usedIds(state).join(",")
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    for (const id of idKey ? idKey.split(",") : []) {
      if (images[id] !== undefined || files.current[id]) continue
      loadImage(assetUrl(id)).then(img => { if (!cancelled) setImages(m => ({ ...m, [id]: img })) })
    }
    return () => { cancelled = true }
  }, [idKey, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const pickFile = useCallback(async (file: File): Promise<string | null> => {
    if (!MIMES.includes(file.type)) { show("error", "Pakai gambar PNG, JPG, atau WebP."); return null }
    if (file.size > MAX_FILE) { show("error", "Ukuran gambar maksimal 5 MB."); return null }
    const id = localId()
    const img = await addFile(id, file)
    if (!img) { delete files.current[id]; show("error", "Gambar tidak bisa dibuka. Coba berkas lain."); return null }
    clear()
    return id
  }, [addFile, show, clear])

  const qty = studioQty(state)
  const zone = state.pickup ? "DIY" : state.province && state.city ? zoneForDestination(state.province, state.city) : null
  const vendors = useVendorOptions({ product: state.product, qty, zone: step === "kirim" ? zone : null, neededBy: state.neededBy || undefined, item: state.item, pkg: state.pkg, destination: step === "kirim" && !state.pickup && state.province && state.city ? { province: state.province, city: state.city } : null })
  const unit = vendors.selected ? Number(vendors.selected.unit_idr) : estimateUnitIdr({ product: state.product, sleeve: state.sleeve, qty: Math.max(1, qty) })

  const samplePlayer = state.mode === "names" ? state.players[0] : null
  const look = useMemo<JerseyLook>(() => ({
    product: state.product, colors: state.colors, collar: state.collar, sleeve: state.sleeve, font: state.font,
    name: samplePlayer?.name || state.name, number: samplePlayer?.number || state.number,
    position: state.position, logoId: state.logoId, art: state.art,
  }), [state, samplePlayer])

  const view = useJersey3d(look)
  const faceSide = (v: boolean) => { setBack(v); setTurnKey(k => k + 1) }

  /** Unggah gambar yang masih di perangkat, lalu simpan desain ke akun. */
  async function save(): Promise<{ id: string; revision: number; state: StudioState } | null> {
    const map: Record<string, string> = {}
    for (const id of usedIds(state)) {
      const blob = files.current[id]
      if (!blob) continue
      const data = await fileToDataUrl(blob as File)
      const r = await postJson("/api/merch/assets", { data, filename: "gambar", kind: "logo_original", licenseAttested: true })
      if (!r.ok) { setError(r.status === 401 ? "Sesimu berakhir. Masuk lagi untuk melanjutkan." : r.data?.error || "Gambar gagal diunggah. Coba lagi."); return null }
      map[id] = r.data.asset.id
    }
    const next = replaceAssetIds(state, map)
    const r = await postJson("/api/merch/designs", designPayload(next, designId))
    if (!r.ok) {
      // Desain milik akun lain (draf lama di perangkat bersama) disimpan sebagai desain baru.
      if (designId && (r.status === 403 || r.status === 404)) setDesignId(null)
      setError(r.data?.error || "Desain belum tersimpan. Coba lagi.")
      return null
    }
    for (const [from, to] of Object.entries(map)) { delete files.current[from]; if (images[from]) setImages(m => ({ ...m, [to]: m[from] })) }
    setState(next)
    setDesignId(r.data.designId)
    return { id: r.data.designId, revision: r.data.revision, state: next }
  }

  async function goLogin() {
    const ok = await persist(state, step, designId)
    if (!ok) { setError("Perangkat ini menolak menyimpan draf. Masuk dulu dari menu profil, lalu buat desainnya lagi."); return }
    window.location.assign(loginHref("/merch/studio/new?draft=1"))
  }

  async function saveOnly() {
    if (!me) return goLogin()
    setBusy("simpan"); setError("")
    try { if (await save()) show("ok", "Desain tersimpan. Buka lagi kapan saja dari Tim & Pesanan.") } finally { setBusy("") }
  }

  /** Pemesanan belum dibuka: simpan desain, ukuran, dan tujuan, lalu masuk daftar yang akan dikabari. */
  async function askNotice() {
    if (joined) { router.push("/merch/my"); return }
    if (!me) return goLogin()
    setBusy("lanjut")
    try {
      const s = await save()
      if (!s) return
      const r = await postJson("/api/merch/waitlist", {
        designId: s.id, qty, roster: studioRoster(s.state),
        ...(zone ? { destination: { province: state.province, city: state.city } } : {}),
      })
      if (!r.ok) {
        if (r.data?.open) setOrdersOpen(true)
        setError(r.data?.error || "Belum bisa didaftarkan. Coba lagi.")
        return
      }
      await clearDraft()
      touched.current = false
      setJoined(true)
    } finally { setBusy("") }
  }

  async function next() {
    setError("")
    if (step === "desain") { setStep("ukuran"); setSelected(null); setBack(state.mode === "names"); window.scrollTo({ top: 0 }); return }
    if (step === "ukuran") {
      if (qty < MIN_ORDER_QTY && state.mode !== "invite") { setError(`Pesanan jersey minimal ${MIN_ORDER_QTY} pcs.`); return }
      if (qty < 1) { setError("Isi minimal satu jersey dulu."); return }
      if (state.mode === "names") {
        const c = checkPlayers(state.players).count
        if (c) { setError(`Ada ${c} isian yang perlu dicek. Lihat baris yang ditandai merah.`); return }
      }
      if (state.mode === "invite") {
        if (!me) return goLogin()
        setBusy("lanjut")
        try {
          const s = await save()
          if (!s) return
          await clearDraft()
          const q = new URLSearchParams({ designId: s.id, qty: String(state.inviteQty), ...(state.art.team ? { name: state.art.team } : {}) })
          router.push(`/merch/team/new?${q}`)
        } finally { setBusy("") }
        return
      }
      setStep("kirim"); window.scrollTo({ top: 0 }); return
    }
    if (ordersOpen === null) return
    if (state.mode === "names" && checkPlayers(state.players).count) { setStep("ukuran"); setError("Daftar tim masih ada yang perlu dicek."); return }
    if (!ordersOpen) return askNotice()
    if (!zone) { setError("Pilih provinsi dan kota tujuan dulu."); return }
    if (vendors.loading) return
    if (!state.pkg) { setError("Pilih paket bahan dulu."); return }
    if (!vendors.selected) { setError("Belum ada pembuat yang siap untuk jumlah ini. Coba ubah jumlahnya."); return }
    if (!me) return goLogin()
    setBusy("lanjut")
    try {
      const s = await save()
      if (!s) return
      const roster = studioRoster(s.state)
      const r = await postJson("/api/merch/quote", {
        kind: "single", designId: s.id, designRevision: s.revision, qty, roster, zone,
        slotId: vendors.selected.slot_id, item: state.item || "atasan", package: state.pkg, extras: Object.entries(state.extras || {}).filter(([, n]) => n > 0).map(([type, spots]) => ({ type, spots })), neededBy: state.neededBy || undefined, rushDays: vendors.rushDays ?? undefined,
        negotiationId: vendors.agreed?.id, ...(state.pickup ? { pickup: true } : { destination: { province: state.province, city: state.city } }),
      })
      if (!r.ok) { setError(r.data?.error || "Harga belum bisa dikunci. Coba lagi."); return }
      await clearDraft()
      router.push(`/merch/checkout?quoteId=${r.data.quote.id}`)
    } finally { setBusy("") }
  }

  const total = vendors.selected && step === "kirim"
    ? priceOf(vendors.selected, qty, vendors.rushDays, vendors.agreed?.agreed_unit_idr ?? null, localPrice(state, qty, vendors.prices)?.addons_idr ?? 0, state.pickup).total : unit * qty
  const needsLogin = !meLoading && !me
  const cta = step === "desain" ? "Pesan"
    : step === "ukuran" ? (state.mode === "invite" ? (needsLogin ? "Masuk & buat tim" : "Buat tim") : "Cek pesanan")
    : !ordersOpen ? (joined ? "Lihat desainku" : needsLogin ? "Masuk & kabari saya" : "Kabari saya")
    : needsLogin ? "Masuk & pesan" : "Lanjut bayar"

  if (!ready) return <div className="m-wrap"><div className="m-empty">Memuat studio…</div></div>

  return (
    <div className="m-wrap st-page">
      <h1 className="st-title">Studio jersey</h1>
      <ol className="st-steps" aria-label="Langkah pemesanan">
        {STUDIO_STEPS.map((s, i) => {
          const at = STUDIO_STEPS.findIndex(x => x.id === step)
          return (
            <li key={s.id}>
              <button type="button" aria-current={s.id === step ? "step" : undefined} data-done={i < at} disabled={i > at} onClick={() => { setStep(s.id); setError("") }}>
                <b>{i + 1}</b>{s.label}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="st-grid" data-step={step}>
        <section className="st-stage" aria-label="Pratinjau jersey">
          <Stage look={look} images={images} back={back} setBack={setBack} turnKey={turnKey} view={view} shorts={shorts}
            selected={selected} onSelect={setSelected}
            onMove={(id, patch) => update(s => patchLayer(s, id, patch))} editable={step === "desain"} />
          <div className="st-side" role="group" aria-label="Sisi jersey">
            <button type="button" aria-pressed={!back} onClick={() => faceSide(false)}>Depan</button>
            <button type="button" aria-pressed={back} onClick={() => faceSide(true)}>Belakang</button>
          </div>
          {step === "desain" && view.available && (
            <button type="button" className="st-view" aria-pressed={view.wanted} onClick={() => view.choose(!view.wanted)}>3D</button>
          )}
          {view.wanted && (
            <div className="st-shorts">
              {step === "desain" && <button type="button" aria-pressed={shorts} onClick={() => setShorts(v => !v)}>Celana</button>}
              {shorts && <small>Celana tidak termasuk</small>}
            </div>
          )}
          <button type="button" className="st-save" onClick={saveOnly} disabled={!!busy}>{busy === "simpan" ? "Menyimpan…" : "Simpan"}</button>
        </section>

        <section className="st-panel" aria-label="Pengaturan">
          <NoticeView notice={notice} />
          {step === "desain" && (
            <DesignStep state={state} update={update} images={images} pickFile={pickFile}
              selected={selected} setSelected={setSelected} back={back} setBack={setBack} />
          )}
          {step === "ukuran" && <SizeStep state={state} update={update} setBack={setBack} />}
          {step === "kirim" && <ShippingStep state={state} update={update} vendors={vendors} zone={zone} qty={qty} closed={ordersOpen === false} joined={joined} />}
        </section>
      </div>

      <div className="st-bar">
        {error && <p className="st-bar-error" role="alert">{error}</p>}
        <div className="st-bar-row">
          <div className="st-bar-price">
            <strong>{fmtIdr(step === "desain" ? unit : total)}</strong>
            <span>
              {step === "desain" ? "perkiraan per jersey"
                : step === "kirim" && vendors.selected ? `${ordersOpen ? "" : "perkiraan "}${qty} jersey, sudah termasuk ongkir`
                : `perkiraan ${qty} jersey, belum ongkir`}
            </span>
          </div>
          <button type="button" className="m-btn m-btn-primary m-btn-lg" onClick={next} disabled={!!busy || meLoading || (step === "kirim" && ordersOpen === null)}>
            {busy === "lanjut" ? "Sebentar…" : cta}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Kanvas dengan lapisan yang bisa disentuh dan digeser langsung. */
function Stage({ look, images, back, setBack, turnKey, view, shorts, selected, onSelect, onMove, editable }: {
  look: JerseyLook
  images: ArtImages
  back: boolean
  setBack: (back: boolean) => void
  turnKey: number
  view: ReturnType<typeof useJersey3d>
  shorts: boolean
  selected: string | null
  onSelect: (id: string | null) => void
  onMove: (id: string, patch: Partial<ArtLayer>) => void
  editable: boolean
}) {
  const box = useRef<HTMLDivElement | null>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const side = back ? "back" : "front"
  const layers = editable ? look.art.layers.filter(l => l.side === side) : []
  // Bidang gambar 376 x 374 dimulai dari (12, 24); lihat VIEW di art/render.
  const toArt = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: 12 + ((e.clientX - r.left) / r.width) * 376, y: 24 + ((e.clientY - r.top) / r.height) * 374 }
  }
  // Gambar biasa tetap tampil sampai jersey 3D siap, lalu dilepas.
  const [ready3d, setReady3d] = useState(false)
  const solid = view.wanted && ready3d

  return (
    <div className="st-canvas" ref={box}>
      {view.wanted && (
        <Jersey3d look={look} images={images} back={back} turnKey={turnKey} shorts={shorts} forced={view.forced} editable={editable}
          selected={selected} onReady={setReady3d} onFail={view.giveUp} onBack={setBack} onSelect={onSelect} onMove={onMove} />
      )}
      {solid ? <div className="art-canvas" aria-hidden="true" /> : <JerseyCanvas look={look} images={images} back={back} scale={dragging ? 1 : 2} />}
      {!solid && layers.map(l => {
        const s = layerHalf(l)
        const active = l.id === selected
        return (
          <button
            key={l.id}
            type="button"
            className="st-layer"
            data-active={active}
            aria-label={l.type === "text" ? `Teks ${l.text}` : "Gambar tambahan"}
            style={{
              left: `${((l.x - 12) / 376) * 100}%`, top: `${((l.y - 24) / 374) * 100}%`,
              width: `${((s.w * 2) / 376) * 100}%`, height: `${((s.h * 2) / 374) * 100}%`,
              transform: `translate(-50%, -50%) rotate(${l.rot}deg)`,
            }}
            onPointerDown={e => {
              onSelect(l.id)
              const p = toArt(e)
              drag.current = { id: l.id, dx: l.x - p.x, dy: l.y - p.y }
              setDragging(true)
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={e => {
              const d = drag.current
              if (!d || d.id !== l.id) return
              const p = toArt(e)
              // Menempel ke garis tengah supaya mudah lurus.
              const x = Math.abs(p.x + d.dx - 200) < 5 ? 200 : p.x + d.dx
              onMove(l.id, { x, y: p.y + d.dy })
            }}
            onPointerUp={() => { drag.current = null; setDragging(false) }}
            onPointerCancel={() => { drag.current = null; setDragging(false) }}
            onKeyDown={e => {
              const k = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]
              if (!k) return
              e.preventDefault()
              onMove(l.id, { x: l.x + k[0], y: l.y + k[1] })
            }}
          />
        )
      })}
    </div>
  )
}
