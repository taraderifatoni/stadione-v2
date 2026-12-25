"use client"

import { useEffect, useRef, useState } from "react"
import { estimateUnitIdr, STANDARD_SIZES } from "@/lib/merch/catalog"
import { MAX_ORDER_ROSTER_ROWS } from "@/lib/merch/order-roster"
import {
  checkPlayers, MAX_IMPORT_CHARS, parseCsv, parsePastedRoster, parseTableRows, SAMPLE_CSV, type ImportResult,
} from "@/lib/merch/roster-import"
import type { Player, RosterMode, StudioState } from "@/lib/merch/art/studio-state"
import { fmtIdr, Stepper } from "../../_ui"
import type { Update } from "./_studio"

type Way = "paste" | "file" | "manual"
const WAYS: ReadonlyArray<{ id: Way; label: string; hint: string }> = [
  { id: "paste", label: "Tempel dari WhatsApp", hint: "Salin daftar timmu, tempel di sini." },
  { id: "file", label: "Upload Excel atau CSV", hint: "Pakai berkas yang sudah kamu punya." },
  { id: "manual", label: "Isi satu per satu", hint: "Cocok untuk tim kecil." },
]
const OTHER: ReadonlyArray<{ id: RosterMode; label: string; hint: string }> = [
  { id: "sizes", label: "Tanpa nama", hint: "Cukup jumlah tiap ukuran." },
  { id: "invite", label: "Pemain isi sendiri", hint: "Bagikan satu tautan ke tim." },
]
const MAX_FILE = 1024 * 1024

const blank = (p: Player) => !p.name && !p.number

/** Daftar tim: tiga cara mengisi, hasilnya selalu tabel yang bisa diubah dan dicek. */
export function SizeStep({ state, update, setBack }: { state: StudioState; update: Update; setBack: (b: boolean) => void }) {
  const [way, setWay] = useState<Way>("paste")
  const [text, setText] = useState("")
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const names = state.mode === "names"
  const check = checkPlayers(state.players)
  const filled = state.players.length

  // Pembeli baru langsung melihat kotak tempel. Isian "jumlah per ukuran" yang belum disentuh tidak ikut terbawa.
  const untouched = state.mode === "sizes" && Object.entries(state.sizes).every(([z, n]) => z === "L" ? n === 1 : !n)
  useEffect(() => { if (untouched) { setBack(true); update(s => ({ ...s, mode: "names" })) } }, [untouched]) // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = (m: RosterMode) => { setBack(m === "names"); update(s => ({ ...s, mode: m })) }
  const setPlayer = (i: number, p: Partial<Player>) =>
    update(s => ({ ...s, players: s.players.map((x, j) => (j === i ? { ...x, ...p } : x)) }))

  const apply = (r: ImportResult) => {
    if (!r.players.length) { setNote({ kind: "error", text: "Belum ada pemain yang terbaca. Pastikan tiap pemain ada di baris sendiri, contoh: Budi 10 L." }); return }
    update(s => {
      const keep = s.players.every(blank) ? [] : s.players
      return { ...s, mode: "names", players: [...keep, ...r.players].slice(0, MAX_ORDER_ROSTER_ROWS) }
    })
    const extra = [r.truncated ? `Hanya ${MAX_ORDER_ROSTER_ROWS} pemain pertama yang diambil.` : "", r.skipped ? `${r.skipped} baris dilewati.` : ""].filter(Boolean).join(" ")
    setNote({ kind: "ok", text: `${r.players.length} pemain terbaca. Periksa tabel di bawah, lalu perbaiki yang ditandai. ${extra}`.trim() })
    setText("")
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setNote(null)
    if (file.size > MAX_FILE) { setNote({ kind: "error", text: "Berkas terlalu besar. Maksimal 1 MB." }); return }
    const ext = file.name.toLowerCase().split(".").pop() || ""
    try {
      if (ext === "xlsx") {
        const { readSheet } = await import("read-excel-file/universal-single-thread")
        const data = (await readSheet(file)) as unknown[][]
        apply(parseTableRows(data.map(r => r.map(c => (c == null ? "" : String(c))))))
      } else if (ext === "csv" || ext === "tsv" || ext === "txt") {
        apply(parseTableRows(parseCsv(await file.text())))
      } else {
        setNote({ kind: "error", text: "Pakai berkas Excel (.xlsx) atau CSV. Berkas lama .xls: simpan ulang sebagai .xlsx." })
      }
    } catch {
      setNote({ kind: "error", text: "Berkas tidak bisa dibaca. Coba simpan ulang dari Excel, atau tempel daftarnya saja." })
    } finally {
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const sampleHref = `data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`
  const addPlayer = () => update(s => {
    const last = s.players[s.players.length - 1]
    return { ...s, mode: "names", players: [...s.players, { name: "", number: "", size: last?.size || "L" }] }
  })

  return (
    <div className="st-body">
      <h2 className="m-h3">Siapa saja yang pakai jersey ini?</h2>

      <div className="st-modes" role="group" aria-label="Cara mengisi daftar tim">
        {WAYS.map(w => (
          <button key={w.id} type="button" aria-pressed={names && way === w.id}
            onClick={() => { setWay(w.id); setNote(null); if (!names) setMode("names") }}>
            <strong>{w.label}</strong><span>{w.hint}</span>
          </button>
        ))}
      </div>

      {names && way === "paste" && (
        <div className="st-box">
          <label htmlFor="rs-text" className="st-label">Tempel daftar di sini</label>
          <textarea id="rs-text" className="m-input rs-text" rows={6} maxLength={MAX_IMPORT_CHARS} value={text}
            placeholder={"Budi 10 L\nAndi 7 M\nRizki 9 XL"} onChange={e => setText(e.target.value)} />
          <p className="st-hint">Bentuk apa saja boleh, selama nama, nomor, dan ukuran ada di satu baris. Daftar dari Excel juga bisa ditempel.</p>
          <button type="button" className="m-btn m-btn-primary m-btn-block" disabled={!text.trim()} onClick={() => apply(parsePastedRoster(text))}>Baca daftar</button>
        </div>
      )}

      {names && way === "file" && (
        <div className="st-box">
          <label htmlFor="rs-file" className="st-label">Pilih berkas Excel atau CSV</label>
          <input id="rs-file" ref={fileRef} className="m-input" type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={e => void onFile(e.target.files?.[0])} />
          <p className="st-hint">Kolom yang dibaca: Nama, Nomor, Ukuran. Maksimal 1 MB dan {MAX_ORDER_ROSTER_ROWS} pemain.</p>
          <a className="m-link" href={sampleHref} download="contoh-daftar-tim.csv">Unduh contoh berkas</a>
        </div>
      )}

      {note && <div className={`m-alert ${note.kind === "ok" ? "m-alert-ok" : "m-alert-info"}`} role="status">{note.text}</div>}

      {names && (
        <>
          <p className="st-hint rs-count" role="status">
            {filled} pemain{check.count ? `, ${check.count} perlu dicek` : filled ? ", semua siap" : ""}
          </p>
          <ul className="st-players">
            {state.players.map((p, i) => {
              const issues = check.issues[i] || []
              const bad = (f: string) => issues.some(x => x.field === f)
              return (
                <li key={i} data-bad={issues.length > 0}>
                  <input className="m-input" aria-label={`Nama pemain ${i + 1}`} placeholder={`Nama ${i + 1}`} value={p.name} aria-invalid={bad("name")}
                    onChange={e => setPlayer(i, { name: e.target.value.toUpperCase().replace(/[^A-Z0-9 .'-]/g, "") })} />
                  <input className="m-input" aria-label={`Nomor pemain ${i + 1}`} placeholder="No" inputMode="numeric" maxLength={3} value={p.number} aria-invalid={bad("number")}
                    onChange={e => setPlayer(i, { number: e.target.value.replace(/\D/g, "") })} />
                  <select className="m-select" aria-label={`Ukuran pemain ${i + 1}`} value={p.size} aria-invalid={bad("size")} onChange={e => setPlayer(i, { size: e.target.value })}>
                    <option value="">Ukuran</option>
                    {STANDARD_SIZES.map(z => <option key={z}>{z}</option>)}
                  </select>
                  <button type="button" aria-label={`Hapus pemain ${i + 1}`} disabled={state.players.length === 1}
                    onClick={() => update(s => ({ ...s, players: s.players.filter((_, j) => j !== i) }))}>×</button>
                  {issues.length > 0 && <p className="rs-issue" role="alert">{issues.map(x => x.message).join(". ")}</p>}
                </li>
              )
            })}
          </ul>
          <button type="button" className="m-btn m-btn-block" disabled={state.players.length >= MAX_ORDER_ROSTER_ROWS} onClick={addPlayer}>Tambah pemain</button>
        </>
      )}

      <div className="rs-other">
        <span className="st-label">Cara lain</span>
        <div className="st-modes" role="group" aria-label="Cara lain mengisi daftar">
          {OTHER.map(m => (
            <button key={m.id} type="button" aria-pressed={state.mode === m.id} onClick={() => setMode(m.id)}>
              <strong>{m.label}</strong><span>{m.hint}</span>
            </button>
          ))}
        </div>
      </div>

      {state.mode === "sizes" && (
        <ul className="st-sizes">
          {STANDARD_SIZES.map(z => (
            <li key={z}>
              <b>{z}</b>
              <Stepper ariaLabel={`Jumlah ukuran ${z}`} value={state.sizes[z] || 0} min={0} max={2000}
                onChange={n => update(s => ({ ...s, sizes: { ...s.sizes, [z]: n } }))} />
            </li>
          ))}
        </ul>
      )}

      {state.mode === "invite" && (
        <div className="st-box">
          <h2>Kira-kira berapa jersey?</h2>
          <Stepper ariaLabel="Perkiraan jumlah jersey" value={state.inviteQty} min={1} max={10000}
            onChange={n => update(s => ({ ...s, inviteQty: n }))}
            chips={[12, 18, 24, 50].map(v => ({ value: v, label: `${v} jersey` }))} />
          <p className="st-hint">Setelah tim dibuat, kamu dapat tautan untuk dibagikan. Tujuan kirim diatur di halaman tim setelah semua pemain mengisi.</p>
        </div>
      )}

      <p className="st-hint">
        Makin banyak makin hemat: 12 jersey sekitar {fmtIdr(estimateUnitIdr({ product: state.product, sleeve: state.sleeve, qty: 12 }))} per jersey, 24 jersey sekitar {fmtIdr(estimateUnitIdr({ product: state.product, sleeve: state.sleeve, qty: 24 }))}.
      </p>
    </div>
  )
}
