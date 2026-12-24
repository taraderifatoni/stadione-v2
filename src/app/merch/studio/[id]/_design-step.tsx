"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { collarVisible, POSITIONS, sleeveOptions } from "@/lib/merch/catalog"
import { ART_FONT_LABELS, ART_PRODUCTS, MAX_LAYER_TEXT, MAX_LAYERS, MAX_TEAM_TEXT, type ArtLayer } from "@/lib/merch/art/spec"
import { branchForProduct, designByCode, type Branch, type Style } from "@/lib/merch/art/catalog"
import { ART_PALETTES, SWATCHES } from "@/lib/merch/art/palettes"
import {
  addLayer, applyDesign, applyPalette, applyProduct, contrastText, moveLayer, patchLayer, removeLayer, type StudioState,
} from "@/lib/merch/art/studio-state"
import type { ArtImages } from "../../_art"
import { CollectionFilter, DesignThumb, useCollection } from "../../_koleksi"
import type { Update } from "./_studio"

type Tab = "desain" | "warna" | "nama" | "tambah"
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: "desain", label: "Desain" }, { id: "warna", label: "Warna" }, { id: "nama", label: "Nama" }, { id: "tambah", label: "Logo & teks" },
]

interface Props {
  state: StudioState
  update: Update
  images: ArtImages
  pickFile: (file: File) => Promise<string | null>
  selected: string | null
  setSelected: (id: string | null) => void
  back: boolean
  setBack: (b: boolean) => void
}

export function DesignStep(p: Props) {
  const [tab, setTab] = useState<Tab>("desain")
  const [rights, setRights] = useState(false)
  return (
    <>
      <div className="st-tabs" role="tablist" aria-label="Bagian desain">
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      {tab === "desain" && <PickDesign {...p} rights={rights} setRights={setRights} />}
      {tab === "warna" && <Colors {...p} />}
      {tab === "nama" && <Names {...p} />}
      {tab === "tambah" && <Extras {...p} rights={rights} setRights={setRights} />}
    </>
  )
}

function Seg<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<{ id: T; label: string }>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="st-field">
      <span className="st-label">{label}</span>
      <div className="st-seg" role="group" aria-label={label}>
        {options.map(o => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}
      </div>
    </div>
  )
}
const plain = (list: readonly string[]) => list.map(v => ({ id: v, label: v }))

function Rights({ rights, setRights }: { rights: boolean; setRights: (v: boolean) => void }) {
  return (
    <label className="m-check">
      <input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} />
      <span>Gambar ini milik saya atau saya punya izin memakainya.</span>
    </label>
  )
}

function FileButton({ label, disabled, onFile }: { label: string; disabled?: boolean; onFile: (f: File) => void }) {
  const ref = useRef<HTMLInputElement | null>(null)
  return (
    <>
      <button type="button" className="m-btn" disabled={disabled} onClick={() => ref.current?.click()}>{label}</button>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label={label}
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f) }} />
    </>
  )
}

function PickDesign({ state, update, pickFile, rights, setRights }: Props & { rights: boolean; setRights: (v: boolean) => void }) {
  const [branch, setBranch] = useState<Branch | null>(() => designByCode(state.art.design)?.branch || branchForProduct(state.product))
  const [style, setStyle] = useState<Style | null>(null)
  const list = useCollection({ branch, style, step: 12 })
  const sleeves = sleeveOptions(state.product)
  return (
    <div className="st-body">
      <CollectionFilter branch={branch} style={style} onBranch={setBranch} onStyle={setStyle} />
      <div className="st-designs">
        {list.items.map(d => (
          <button key={d.code} type="button" aria-pressed={!state.art.base && state.art.design === d.code} onClick={() => update(s => applyDesign(s, d.code))}>
            <DesignThumb design={d} />
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      {!list.items.length && <p className="st-hint">Belum ada desain dengan gaya ini. Pilih gaya lain.</p>}
      {list.left > 0 && <button type="button" className="m-btn m-btn-block" onClick={list.showMore}>Tampilkan lagi ({list.left})</button>}

      <div className="st-box">
        <h2>Pakai desain sendiri</h2>
        <p className="st-hint">Unggah satu gambar untuk menutup seluruh jersey. Ukuran dan letak akhirnya disesuaikan bersama pembuat sebelum dicetak.</p>
        {state.art.base ? (
          <button type="button" className="m-btn" onClick={() => update(s => ({ ...s, art: { ...s.art, design: s.art.design || "SB-06", base: null } }))}>Kembali ke koleksi</button>
        ) : (
          <>
            <Rights rights={rights} setRights={setRights} />
            <FileButton label="Pilih gambar" disabled={!rights} onFile={async f => {
              const id = await pickFile(f)
              if (id) update(s => ({ ...s, art: { ...s.art, base: id } }))
            }} />
          </>
        )}
      </div>

      <Seg label="Untuk olahraga" options={plain(ART_PRODUCTS)} value={state.product} onChange={v => update(s => applyProduct(s, v))} />
      {collarVisible(state.product) && <Seg label="Kerah" options={plain(["Bulat", "V", "Polo"])} value={state.collar} onChange={v => update(s => ({ ...s, collar: v }))} />}
      {state.product !== "Basket" && <Seg label="Lengan" options={plain(sleeves)} value={state.sleeve} onChange={v => update(s => ({ ...s, sleeve: v }))} />}
      <p className="st-hint">
        Mencari yang lain? <Link className="m-link" href="/merch/studio/new?product=Hoodie">Hoodie</Link>, <Link className="m-link" href="/merch/studio/new?product=Tote%20bag">tote bag</Link>, dan <Link className="m-link" href="/merch/studio/new?product=Topi">topi</Link> juga ada.
      </p>
    </div>
  )
}

type Part = "0" | "1" | "2" | "collar" | "cuff" | "sleeve"
const PARTS: ReadonlyArray<{ id: Part; label: string }> = [
  { id: "0", label: "Utama" }, { id: "1", label: "Kedua" }, { id: "2", label: "Aksen" },
  { id: "collar", label: "Kerah" }, { id: "cuff", label: "Tepi" }, { id: "sleeve", label: "Lengan" },
]

function SwatchPicker({ value, onPick, label }: { value: string; onPick: (hex: string) => void; label: string }) {
  return (
    <div className="st-swatches" role="group" aria-label={label}>
      {SWATCHES.map(c => (
        <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={c === value} style={{ background: c, color: contrastText(c) }} onClick={() => onPick(c)} />
      ))}
      <label className="st-custom">
        <input type="color" value={value} onChange={e => onPick(e.target.value.toLowerCase())} />
        <span>Warna lain</span>
      </label>
    </div>
  )
}

function Colors({ state, update }: Props) {
  const [part, setPart] = useState<Part>("0")
  const hasSleeve = state.product !== "Basket" && state.sleeve !== "Singlet"
  const parts = PARTS.filter(p => p.id !== "sleeve" || hasSleeve)
  const design = designByCode(state.art.design)
  const get = (p: Part): string | null => p === "collar" || p === "cuff" || p === "sleeve" ? state.art.parts[p] : state.colors[Number(p)]
  const set = (p: Part, hex: string | null) => update(s => {
    if (p === "collar" || p === "cuff" || p === "sleeve") return { ...s, art: { ...s.art, parts: { ...s.art.parts, [p]: hex } } }
    const colors = [...s.colors] as StudioState["colors"]
    colors[Number(p)] = hex as string
    return { ...s, colors }
  })
  const current = get(part)
  const isActive = (c: readonly string[]) => c.every((x, i) => x === state.colors[i])
  return (
    <div className="st-body">
      <div className="st-field">
        <span className="st-label">Paduan siap pakai</span>
        <div className="st-palettes">
          {design && (
            <button type="button" aria-pressed={isActive(design.colors)} onClick={() => update(s => applyDesign(s, design.code))}>
              <i>{design.colors.map((c, i) => <b key={i} style={{ background: c }} />)}</i><span>Warna asli</span>
            </button>
          )}
          {ART_PALETTES.map(p => (
            <button key={p.name} type="button" aria-pressed={isActive(p.colors)} onClick={() => update(s => applyPalette(s, p.colors))}>
              <i>{p.colors.map((c, i) => <b key={i} style={{ background: c }} />)}</i><span>{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="st-field">
        <span className="st-label">Atur per bagian</span>
        <div className="st-parts" role="group" aria-label="Bagian jersey">
          {parts.map(p => {
            const c = get(p.id)
            return (
              <button key={p.id} type="button" aria-pressed={p.id === part} onClick={() => setPart(p.id)}>
                <i style={c ? { background: c } : undefined} data-empty={!c} />{p.label}
              </button>
            )
          })}
        </div>
        {part === "sleeve" && (
          <button type="button" className="m-btn m-btn-sm" aria-pressed={!current} onClick={() => set("sleeve", null)}>Lengan ikut motif</button>
        )}
        <SwatchPicker label={`Warna ${parts.find(p => p.id === part)?.label}`} value={current || state.colors[0]} onPick={hex => set(part, hex)} />
        <p className="st-hint">
          {state.art.base ? "Gambar milikmu tidak berubah warna. Kerah, tepi, dan lengan tetap bisa diatur."
            : "Beberapa gambar tokoh dan hiasan punya warna tetap, jadi tidak ikut berubah."}
        </p>
      </div>
    </div>
  )
}

function Names({ state, update, setBack }: Props) {
  return (
    <div className="st-body">
      <div className="m-field">
        <label htmlFor="st-team">Nama tim di dada</label>
        <input id="st-team" className="m-input" maxLength={MAX_TEAM_TEXT} placeholder="Contoh: Garuda FC" value={state.art.team}
          onFocus={() => setBack(false)}
          onChange={e => { const team = e.target.value.replace(/[^\p{L}\p{N} .,'&!?#@:/()+-]/gu, ""); update(s => ({ ...s, art: { ...s.art, team } })) }} />
      </div>
      {!state.logoId && (
        <Seg label="Lambang" value={state.art.crest} onChange={v => update(s => ({ ...s, art: { ...s.art, crest: v } }))}
          options={[{ id: "initial", label: "Huruf depan tim" }, { id: "none", label: "Tanpa lambang" }]} />
      )}
      <div className="st-two">
        <div className="m-field">
          <label htmlFor="st-name">Contoh nama punggung</label>
          <input id="st-name" className="m-input" maxLength={16} placeholder="RAKA" value={state.name} onFocus={() => setBack(true)}
            onChange={e => { const name = e.target.value.toUpperCase().replace(/[^A-Z0-9 .'-]/g, ""); update(s => ({ ...s, name, ...withSample(s, { name }) })) }} />
        </div>
        <div className="m-field">
          <label htmlFor="st-number">Nomor</label>
          <input id="st-number" className="m-input" inputMode="numeric" maxLength={3} placeholder="10" value={state.number} onFocus={() => setBack(true)}
            onChange={e => { const number = e.target.value.replace(/\D/g, ""); update(s => ({ ...s, number, ...withSample(s, { number }) })) }} />
        </div>
      </div>
      <p className="st-hint">Nama dan nomor semua pemain diisi di langkah Ukuran.</p>
      <Seg label="Huruf nama dan nomor" value={String(state.font)} onChange={v => { setBack(true); update(s => ({ ...s, font: Number(v) })) }}
        options={ART_FONT_LABELS.map((label, i) => ({ id: String(i), label }))} />
    </div>
  )
}

/** Mengisi contoh nama berarti jersey bernama: pemain pertama langsung memakainya. */
function withSample(s: StudioState, patch: { name?: string; number?: string }): Partial<StudioState> {
  if (s.players.length > 1) return {}
  const first = { ...s.players[0], ...patch }
  return { players: [first], mode: first.name || first.number ? "names" : "sizes" }
}

function Extras({ state, update, images, pickFile, selected, setSelected, back, setBack, rights, setRights }: Props & { rights: boolean; setRights: (v: boolean) => void }) {
  const [text, setText] = useState("")
  const side = back ? "back" as const : "front" as const
  const full = state.art.layers.length >= MAX_LAYERS
  const layer = state.art.layers.find(l => l.id === selected) || null
  const patch = (p: Partial<ArtLayer>) => layer && update(s => patchLayer(s, layer.id, p))
  const add = (input: Parameters<typeof addLayer>[1]) => {
    // Id dihitung dari keadaan sekarang supaya lapisan baru langsung terpilih.
    const { id } = addLayer(state, input)
    if (!id) return
    update(s => addLayer(s, input).state)
    setSelected(id)
  }
  const addText = () => {
    const t = text.trim().replace(/[^\p{L}\p{N} .,'&!?#@:/()+-]/gu, "")
    if (!t) return
    add({ type: "text", side, text: t, color: contrastText(state.colors[0]) })
    setText("")
  }
  return (
    <div className="st-body">
      <Rights rights={rights} setRights={setRights} />
      <div className="st-box">
        <h2>Logo tim</h2>
        {state.logoId ? (
          <>
            <Seg label="Letak logo" options={POSITIONS.map((label, i) => ({ id: String(i), label }))} value={String(state.position)}
              onChange={v => { setBack(false); update(s => ({ ...s, position: Number(v) })) }} />
            <button type="button" className="m-btn m-btn-sm" onClick={() => update(s => ({ ...s, logoId: null }))}>Lepas logo</button>
          </>
        ) : (
          <FileButton label="Unggah logo" disabled={!rights} onFile={async f => {
            const id = await pickFile(f)
            if (id) { setBack(false); update(s => ({ ...s, logoId: id })) }
          }} />
        )}
      </div>

      <div className="st-box">
        <h2>Sponsor, gambar, dan teks</h2>
        <p className="st-hint">Ditaruh di sisi {back ? "belakang" : "depan"}. Geser langsung di gambar jersey.</p>
        <form className="st-addtext" onSubmit={e => { e.preventDefault(); addText() }}>
          <input className="m-input" aria-label="Teks tambahan" placeholder="Tulis nama sponsor" maxLength={MAX_LAYER_TEXT} value={text} onChange={e => setText(e.target.value)} />
          <button type="submit" className="m-btn" disabled={full || !text.trim()}>Tambah</button>
        </form>
        <FileButton label="Tambah gambar" disabled={!rights || full} onFile={async f => {
          const id = await pickFile(f)
          if (id) add({ type: "image", side, assetId: id })
        }} />
        {full && <p className="st-hint">Sudah {MAX_LAYERS} tambahan, itu batasnya. Hapus salah satu untuk menambah lagi.</p>}
        {state.art.layers.length > 0 && (
          <div className="st-layers" role="group" aria-label="Daftar tambahan">
            {state.art.layers.map(l => (
              <button key={l.id} type="button" aria-pressed={l.id === selected} onClick={() => { setSelected(l.id === selected ? null : l.id); setBack(l.side === "back") }}>
                {l.type === "text" ? l.text : images[l.assetId || ""] === false ? "Gambar (tidak ditemukan)" : "Gambar"}
                <small>{l.side === "back" ? "Belakang" : "Depan"}</small>
              </button>
            ))}
          </div>
        )}
      </div>

      {layer && (
        <div className="st-box" aria-label="Atur tambahan terpilih">
          <h2>Atur {layer.type === "text" ? "teks" : "gambar"}</h2>
          <label className="st-range">Besar
            <input type="range" min={0.3} max={4} step={0.05} value={layer.scale} onChange={e => patch({ scale: Number(e.target.value) })} />
          </label>
          <label className="st-range">Miring
            <input type="range" min={-90} max={90} step={1} value={layer.rot} onChange={e => patch({ rot: Number(e.target.value) })} />
          </label>
          {layer.type === "text" && <SwatchPicker label="Warna teks" value={layer.color || "#ffffff"} onPick={hex => patch({ color: hex })} />}
          <div className="m-btn-row">
            <button type="button" className="m-btn m-btn-sm" onClick={() => patch({ x: 200, rot: 0 })}>Ke tengah</button>
            <button type="button" className="m-btn m-btn-sm" onClick={() => { patch({ side: layer.side === "front" ? "back" : "front" }); setBack(layer.side === "front") }}>
              Pindah ke {layer.side === "front" ? "belakang" : "depan"}
            </button>
            <button type="button" className="m-btn m-btn-sm" onClick={() => update(s => moveLayer(s, layer.id, 1))}>Naikkan</button>
            <button type="button" className="m-btn m-btn-sm" onClick={() => update(s => moveLayer(s, layer.id, -1))}>Turunkan</button>
            <button type="button" className="m-btn m-btn-sm m-btn-danger" onClick={() => { update(s => removeLayer(s, layer.id)); setSelected(null) }}>Hapus</button>
          </div>
        </div>
      )}
    </div>
  )
}
