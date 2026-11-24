"use client"

import { useState } from "react"

type Mode = "loading" | "error" | "empty" | "data"
const LABEL: Record<Mode, string> = {
  loading: "Memuat klub…", error: "Status klub tidak tersedia",
  empty: "Belum ada klub", data: "QA Club",
}

export default function DashboardStatesPreview() {
  const [mode, setMode] = useState<Mode>("error")
  const unavailable = mode === "error" || mode === "loading"
  return (
    <main className="ju-content ju-preview-shell">
      <div className="ju-preview-toolbar" aria-label="Kontrol fixture visual">
        {(Object.keys(LABEL) as Mode[]).map((m) => (
          <button key={m} className="ju-btn" aria-pressed={mode === m}
            data-active={mode === m} onClick={() => setMode(m)}>{m}</button>
        ))}
      </div>
      {mode === "error" && <div className="ju-preview-error" role="alert" style={{ marginBottom: 18 }}>Data klub belum bisa diverifikasi. Muat ulang halaman.</div>}
      <div className="ju-grid ju-grid-4">
        <div className="ju-card"><div className="ju-kpi-label">Klub</div>
          <div className="ju-kpi-value">{mode === "loading" ? "…" : LABEL[mode]}</div>
          <div className="ju-kpi-foot">{unavailable ? "Status klub belum terverifikasi" : mode === "empty" ? "Tidak ada keanggotaan klub" : "Peran: OWNER"}</div></div>
        <div className="ju-card"><div className="ju-kpi-label">Kompetisi</div>
          <div className="ju-kpi-value">{mode === "data" ? "Liga 2" : "—"}</div>
          <div className="ju-kpi-foot">{mode === "data" ? "Tier liga aktif" : "Belum tersedia"}</div></div>
        <div className="ju-card"><div className="ju-kpi-label">Playbook</div>
          <div className="ju-kpi-value">{mode === "loading" ? "…" : mode === "error" ? "—" : mode === "data" ? 2 : 0}</div>
          <div className="ju-kpi-foot">{mode === "error" ? "Dokumen belum terverifikasi" : mode === "loading" ? "Memuat…" : mode === "data" ? "Dokumen tersimpan" : "Belum ada playbook"}</div></div>
        <div className="ju-card"><div className="ju-kpi-label">Kebijakan akses</div>
          <div className="ju-kpi-value">Berbasis klub</div>
          <div className="ju-kpi-foot">Anda hanya melihat data klub Anda.</div></div>
      </div>
      <h3 className="ju-section-title">Playbook terbaru</h3>
      <div className="ju-card">
        {mode === "loading" && <div className="ju-empty" role="status">Memuat daftar playbook…</div>}
        {mode === "error" && <div className="ju-empty" role="alert">Daftar playbook belum bisa diverifikasi. Muat ulang halaman.</div>}
        {mode === "empty" && <div className="ju-empty">Belum ada playbook. Mulai dari Owner Vision Wizard.</div>}
        {mode === "data" && (
          <table className="ju-table">
            <thead><tr><th>Nama</th><th>Target</th><th>Status</th><th>Dibuat</th></tr></thead>
            <tbody>
              <tr><td>Visi 2026/27</td><td>Stabilitas skuad</td><td><span className="ju-badge">DRAFT</span></td><td>12 Nov 2026</td></tr>
              <tr><td>Playbook Liga 2</td><td>Efisiensi biaya</td><td><span className="ju-badge ju-badge-active">FINAL</span></td><td>18 Nov 2026</td></tr>
            </tbody>
          </table>
        )}
      </div>
    </main>
  )
}
