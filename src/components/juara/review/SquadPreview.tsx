"use client"

import { useRef, useState } from "react"

/**
 * D3 visual preview — DATA SINTETIS. Bukan modul produksi, bukan KPI riil.
 * Route ini hanya untuk review visual (lihat D3_PREMIUM_VISUAL_BRIEF.md).
 */

type ViewMode = "loaded" | "loading" | "empty" | "error"

type Player = {
  id: string
  name: string
  pos: string
  age: number
  minutes: number
  readiness: number
  status: string
}

const SYNTHETIC: Player[] = [
  { id: "S1", name: "Pemain Alpha", pos: "GK", age: 21, minutes: 900, readiness: 82, status: "Pemain inti" },
  { id: "S2", name: "Pemain Bravo", pos: "CB", age: 24, minutes: 810, readiness: 76, status: "Pemain inti" },
  { id: "S3", name: "Pemain Charlie", pos: "MF", age: 19, minutes: 640, readiness: 71, status: "Rotasi" },
  { id: "S4", name: "Pemain Delta", pos: "FW", age: 22, minutes: 520, readiness: 68, status: "Rotasi" },
]

export default function SquadPreview() {
  const [mode, setMode] = useState<ViewMode>("loaded")
  const [selected, setSelected] = useState<Player | null>(null)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({})
  function closeInspector() {
    const id = selected?.id
    setInspectorOpen(false)
    if (id) requestAnimationFrame(() => rowRefs.current[id]?.focus())
  }

  const rows = mode === "empty" || mode === "error" ? [] : SYNTHETIC
  const choose = (p: Player) => {
    setSelected(p)
    setInspectorOpen(true)
  }

  return (
    <main className="ju-content ju-preview-shell">
      <div className="ju-preview-banner" data-testid="synthetic-banner">
        <b>PREVIEW VISUAL — DATA SINTETIS</b>
        <span>Tidak terhubung ke klub, keuangan, atau data anak riil. Bukan menu produksi.</span>
      </div>

      <div className="ju-board-head" style={{ marginTop: 18 }}>
        <div>
          <h1 style={{ fontSize: 20, margin: 0 }}>Preview Skuad — data sintetis</h1>
          <div className="ju-board-meta">Klub contoh · Musim 2026/27 · data sintetis · bukan menu produksi</div>
        </div>
        <nav aria-label="Status tampilan" className="ju-preview-toolbar" style={{ margin: 0 }}>
          {(["loaded", "loading", "empty", "error"] as ViewMode[]).map((m) => (
            <button
              key={m}
              className="ju-btn"
              data-active={mode === m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m}
            </button>
          ))}
        </nav>
      </div>

      <div className="ju-board-layout" style={{ marginTop: 14 }}>
        <section className="ju-board-main" aria-label="Ringkasan dan skuad">
          <div className="ju-card">
            <h2 style={{ fontSize: 14, margin: "0 0 8px" }}>Ringkasan rapat (sintetis)</h2>
            <p className="ju-inline-note">
              Prioritas dan ringkasan di bawah berasal dari data contoh. Nilai kas, gaji, dan
              valuasi tidak ditampilkan karena belum tersedia pada slice ini.
            </p>
            <ul style={{ fontSize: 13, lineHeight: 1.7, paddingLeft: 18, margin: "8px 0 0" }}>
              <li>Kontrak pemain kunci — menunggu keputusan (sintetis)</li>
              <li>Beban perjalanan musim — belum tersedia</li>
              <li>Perjanjian sponsor — belum tersedia</li>
            </ul>
          </div>

          <h3 className="ju-section-title">Skuad — tabel sintetis</h3>
          <div className="ju-card" style={{ padding: 0, overflow: "hidden" }}>
            {mode === "loading" && (
              <div aria-busy="true" aria-label="Memuat" style={{ padding: 16, display: "grid", gap: 10 }}>
                <div className="ju-skeleton" style={{ width: "70%" }} />
                <div className="ju-skeleton" style={{ width: "90%" }} />
                <div className="ju-skeleton" style={{ width: "60%" }} />
              </div>
            )}
            {mode === "error" && (
              <div className="ju-preview-error" role="alert" style={{ margin: 16 }}>
                Gagal memuat data sintetis. Contoh tampilan error — tidak ada state yang berubah.
              </div>
            )}
            {mode === "empty" && (
              <div className="ju-empty" role="status">Belum ada pemain sintetis pada klub contoh.</div>
            )}
            {mode === "loaded" && (
              <table className="ju-table" style={{ margin: 0 }}>
                <thead>
                  <tr>
                    <th scope="col">Pemain</th>
                    <th scope="col">Pos</th>
                    <th scope="col" className="ju-num">Umur</th>
                    <th scope="col" className="ju-num">Menit</th>
                    <th scope="col" className="ju-num">Readiness</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr
                      key={p.id}
                      ref={(el) => { rowRefs.current[p.id] = el }}
                      tabIndex={0}
                      data-selected={selected?.id === p.id}
                      aria-selected={selected?.id === p.id}
                      onClick={() => choose(p)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(p) }
                      }}
                    >
                      <td>{p.name}</td>
                      <td>{p.pos}</td>
                      <td className="ju-num">{p.age}</td>
                      <td className="ju-num">{p.minutes}</td>
                      <td className="ju-num">{p.readiness}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {mode === "loaded" && (
            <p className="ju-state-note">Klik atau tekan Enter pada baris untuk membuka inspector.</p>
          )}
          {mode === "loading" && (
            <p className="ju-state-note" role="status">Memuat data sintetis…</p>
          )}
        </section>

        {inspectorOpen && selected && mode === "loaded" && (
          <aside className="ju-inspector" aria-label="Inspector pemain" data-testid="inspector">
            <h3>{selected.name}</h3>
            <div className="ju-inspector-sub">{selected.pos} · skuad sintetis · profil 360°</div>
            <div className="ju-inspector-grid">
              <div className="ju-inspector-field"><span>Menit</span><b>{selected.minutes}</b></div>
              <div className="ju-inspector-field"><span>Readiness</span><b>{selected.readiness}</b></div>
              <div className="ju-inspector-field"><span>Umur</span><b>{selected.age}</b></div>
              <div className="ju-inspector-field"><span>Status</span><b>{selected.status}</b></div>
            </div>
            <div className="ju-inspector-actions">
              <button className="ju-btn ju-btn-primary" onClick={closeInspector}>
                Tutup inspector
              </button>
              <button className="ju-btn" onClick={() => setSelected(SYNTHETIC[0])}>
                Ganti contoh
              </button>
            </div>
          </aside>
        )}
        {!inspectorOpen && mode === "loaded" && (
          <aside className="ju-inspector" aria-label="Inspector tertutup">
            <h3>Inspector tertutup</h3>
            <p className="ju-inspector-sub">Pilih baris untuk membuka kembali.</p>
            <button className="ju-btn ju-btn-primary" onClick={() => setInspectorOpen(true)}>
              Buka inspector
            </button>
          </aside>
        )}
      </div>
    </main>
  )
}
