"use client"

import { useRef, useState } from "react"
import { juaraLabel } from "@/lib/juara/labels"

type ViewMode = "loaded" | "empty" | "error"
type Decision = { id: string; title: string; owner: string; status: string; impact: string }

const DECISIONS: Decision[] = [
  { id: "D1", title: "Perpanjangan kontrak pemain kunci", owner: juaraLabel("SPORTING_DIRECTOR"), status: "Menunggu keputusan", impact: "Skuad" },
  { id: "D2", title: "Pagu transfer jendela berikutnya", owner: juaraLabel("FINANCE_CONTROLLER"), status: "Belum tersedia", impact: "Keuangan" },
  { id: "D3", title: "Perjanjian sponsor", owner: "Komisi Komersial", status: "Belum tersedia", impact: "Komersial" },
]

export default function BoardroomContent() {
  const [mode, setMode] = useState<ViewMode>("loaded")
  const [selected, setSelected] = useState<Decision | null>(null)
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({})
  const rows = mode === "loaded" ? DECISIONS : []
  function closeInspector() {
    const id = selected?.id
    setSelected(null)
    if (id) requestAnimationFrame(() => rowRefs.current[id]?.focus())
  }

  return (
    <div className="ju-preview-shell">
      <div className="ju-preview-toolbar" aria-label="Kontrol review">
        {(["loaded", "empty", "error"] as ViewMode[]).map((m) => (
          <button key={m} className="ju-btn" aria-pressed={mode === m}
            data-active={mode === m} onClick={() => setMode(m)}>{m}</button>
        ))}
      </div>

      <div className="ju-board-layout">
        <section className="ju-board-main" aria-label="Agenda keputusan">
          <div className="ju-card">
            <h2 style={{ fontSize: 14, margin: "0 0 8px" }}>Ringkasan rapat (data contoh)</h2>
            <p className="ju-inline-note">
              Hanya keputusan dengan data tersedia yang ditampilkan. Angka kas, gaji, dan valuasi
              sengaja tidak di tampilkan karena belum tersedia pada slice ini.
            </p>
          </div>
          <h3 className="ju-section-title">Keputusan perlu perhatian</h3>
          <div className="ju-card" style={{ padding: 0, overflow: "hidden" }}>
            {mode === "error" && (
              <div className="ju-preview-error" role="alert" style={{ margin: 16 }}>
                Gagal memuat data contoh. Tidak ada state yang berubah.
              </div>
            )}
            {mode === "empty" && (
              <div className="ju-empty" role="status">Belum ada keputusan yang perlu ditinjau.</div>
            )}
            {mode === "loaded" && (
              <table className="ju-table" style={{ margin: 0 }}>
                <thead><tr><th scope="col">Keputusan</th><th scope="col">Owner</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {rows.map((d) => (
                    <tr key={d.id} ref={(el) => { rowRefs.current[d.id] = el }} tabIndex={0} data-selected={selected?.id === d.id}
                      aria-selected={selected?.id === d.id} onClick={() => setSelected(d)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(d) } }}>
                      <td>{d.title}</td><td>{d.owner}</td><td><span className="ju-badge">{d.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {mode === "loaded" && selected && (
          <aside className="ju-inspector" data-testid="decision-inspector" aria-label="Inspector keputusan">
            <h3>{selected.title}</h3>
            <div className="ju-inspector-sub">Dampak: {selected.impact} · data contoh</div>
            <div className="ju-inspector-grid">
              <div className="ju-inspector-field"><span>Owner</span><b>{selected.owner}</b></div>
              <div className="ju-inspector-field"><span>Status</span><b>{selected.status}</b></div>
            </div>
            <div className="ju-inspector-actions">
              <button className="ju-btn" onClick={closeInspector} aria-label="Tutup inspector dan kembali">
                Tutup inspector
              </button>
            </div>
            <p className="ju-state-note">Belum ada aksi nyata pada slice review ini.</p>
          </aside>
        )}
      </div>
    </div>
  )
}
