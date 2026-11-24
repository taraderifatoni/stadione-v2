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
      {mode === "error" && <div className="ju-preview-error" role="alert">Data klub belum bisa diverifikasi. Muat ulang halaman.</div>}
      <div className="ju-grid ju-grid-4">
        <div className="ju-card"><div className="ju-kpi-label">Klub</div>
          <div className="ju-kpi-value">{mode === "loading" ? "…" : LABEL[mode]}</div>
          <div className="ju-kpi-foot">{unavailable ? "Status klub belum terverifikasi" : "Peran: OWNER"}</div></div>
        <div className="ju-card"><div className="ju-kpi-label">Kompetisi</div>
          <div className="ju-kpi-value">{mode === "data" ? "LIGA_2" : "—"}</div>
          <div className="ju-kpi-foot">{mode === "data" ? "Tier liga aktif" : "Belum tersedia"}</div></div>
        <div className="ju-card"><div className="ju-kpi-label">Playbook</div>
          <div className="ju-kpi-value">{mode === "loading" ? "…" : mode === "error" ? "—" : 0}</div>
          <div className="ju-kpi-foot">{mode === "error" ? "Dokumen belum terverifikasi" : mode === "data" ? "Belum ada playbook" : "Memuat…"}</div></div>
        <div className="ju-card"><div className="ju-kpi-label">Kebijakan akses</div>
          <div className="ju-kpi-value">Berbasis klub</div>
          <div className="ju-kpi-foot">Anda hanya melihat data klub Anda.</div></div>
      </div>
      <h3 className="ju-section-title">Playbook terbaru</h3>
      <div className="ju-card">
        {mode === "loading" && <div className="ju-empty" role="status">Memuat daftar playbook…</div>}
        {mode === "error" && <div className="ju-empty" role="alert">Daftar playbook belum bisa diverifikasi. Muat ulang halaman.</div>}
        {mode === "empty" && <div className="ju-empty">Belum ada playbook. Mulai dari Owner Vision Wizard.</div>}
        {mode === "data" && <p className="ju-inline-note">Contoh baris playbook (fixture visual).</p>}
      </div>
    </main>
  )
}
