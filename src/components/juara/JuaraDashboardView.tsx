"use client"

import Link from "next/link"
import { ArrowRight, Compass, FileText, Layers3, ShieldCheck } from "lucide-react"

export type Membership = {
  clubId: string; role: string; clubName: string; leagueTier: string | null
} | null
export type Playbook = {
  id: string; version_name: string | null; target_sporting_outcome: string
  status: string; created_at: string
}
export type LoadState = "loading" | "ready" | "unavailable"

export interface DashboardViewProps {
  membership: Membership
  playbooks: Playbook[]
  clubState: LoadState
  playbookState: LoadState
  error: string | null
  loading: boolean
  onRetry?: () => void
}

const TIER: Record<string, string> = {
  LIGA_1: "Liga 1", LIGA_2: "Liga 2", LIGA_3: "Liga 3", ACADEMY_PRO: "Akademi",
}

/** The REAL dashboard presentation, shared by the production page and the labelled fixture. */
export default function JuaraDashboardView({
  membership, playbooks, clubState, playbookState, error, loading, onRetry,
}: DashboardViewProps) {
  const visibleMembership = clubState === "ready" ? membership : null
  return (
    <section className="ju-dashboard" aria-label="Ringkasan klub">
      <div className="ju-pagehead">
        <h2>Selamat datang{visibleMembership ? `, ${visibleMembership.clubName}` : ""}</h2>
        <p>{loading ? "Memuat ringkasan..." : "Ringkasan kondisi klub dan langkah berikutnya."}</p>
      </div>

      {error && <div className="ju-dashboard-error">
        <p className="ju-error" role="alert">{error}</p>
        {onRetry && <button type="button" className="ju-btn ju-btn-primary" disabled={loading} onClick={onRetry}>Coba lagi</button>}
      </div>}

      <div className="ju-grid ju-grid-4">
        <div className="ju-card">
          <div className="ju-kpi-label">Klub</div>
          <div className="ju-kpi-value" style={{ fontSize: 20 }}>{clubState === "loading" ? "…" : visibleMembership?.clubName ?? "—"}</div>
          <div className="ju-kpi-foot">{clubState === "unavailable" ? "Status klub tidak tersedia"
            : clubState === "loading" ? "Memuat klub…"
            : visibleMembership ? `Peran: ${visibleMembership.role}` : "Belum ada klub"}</div>
        </div>
        <div className="ju-card">
          <div className="ju-kpi-label">Kompetisi</div>
          <div className="ju-kpi-value" style={{ fontSize: 20 }}>
            {visibleMembership?.leagueTier ? TIER[visibleMembership.leagueTier] ?? visibleMembership.leagueTier : "—"}
          </div>
          <div className="ju-kpi-foot">{clubState === "loading" ? "Memuat kompetisi…" : clubState === "unavailable" ? "Kompetisi tidak tersedia" : visibleMembership?.leagueTier ? "Tier liga aktif" : "Kompetisi belum diatur"}</div>
        </div>
        <div className="ju-card">
          <div className="ju-kpi-label">Playbook</div>
          <div className="ju-kpi-value">{playbookState === "loading" ? "…" : playbookState === "unavailable" ? "—" : playbooks.length}</div>
          <div className="ju-kpi-foot">{playbookState === "unavailable" ? "Dokumen belum terverifikasi"
            : playbookState === "loading" ? "Memuat…"
            : playbooks.length === 0 ? "Belum ada playbook" : "Dokumen tersimpan"}</div>
        </div>
        <div className="ju-card">
          <div className="ju-kpi-label">Kebijakan akses</div>
          <div className="ju-kpi-value" style={{ fontSize: 20 }}>Berbasis klub</div>
          <div className="ju-kpi-foot"><ShieldCheck size={12} aria-hidden="true" /> Anda hanya melihat data klub Anda.</div>
        </div>
      </div>

      <h3 className="ju-section-title">Langkah berikutnya</h3>
      <div className="ju-grid ju-grid-2">
        <Link href="/juara/vision" className="ju-card" style={{ textDecoration: "none", color: "inherit" }}>
          <h3><Compass size={16} aria-hidden="true" /> Owner Vision Wizard</h3>
          <p className="ju-inline-note">Susun target, identitas skuad, dan pagu finansial dalam 5 langkah. Hasilnya bisa disimpan dan diunduh sebagai PDF.</p>
          <span className="ju-link" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 12, fontSize: 13 }}>Buka wizard <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
        <Link href="/juara/playbooks" className="ju-card" style={{ textDecoration: "none", color: "inherit" }}>
          <h3><Layers3 size={16} aria-hidden="true" /> Arsip Playbook</h3>
          <p className="ju-inline-note">Lihat playbook yang sudah dibuat, statusnya, dan tanggal penyusunannya.</p>
          <span className="ju-link" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 12, fontSize: 13 }}>Lihat arsip <ArrowRight size={14} aria-hidden="true" /></span>
        </Link>
      </div>

      <h3 className="ju-section-title">Playbook terbaru</h3>
      <div className="ju-card">
        {playbookState === "loading" ? (
          <div className="ju-empty" role="status" aria-live="polite">Memuat daftar playbook…</div>
        ) : playbookState === "unavailable" ? (
          <div className="ju-empty" role="alert">
            <FileText size={26} aria-hidden="true" />
            <p>Daftar playbook belum tersedia. Silakan coba lagi.</p>
          </div>
        ) : playbooks.length === 0 ? (
          <div className="ju-empty">
            <FileText size={26} aria-hidden="true" />
            <p>Belum ada playbook. Mulai dari Owner Vision Wizard.</p>
            <Link className="ju-btn ju-btn-primary" href="/juara/vision">Buat playbook pertama</Link>
          </div>
        ) : (
          <div className="ju-dashboard-table" role="region" aria-label="Playbook terbaru, geser untuk melihat seluruh kolom" tabIndex={0}>
          <table className="ju-table">
            <thead><tr><th>Nama</th><th>Target</th><th>Status</th><th>Dibuat</th></tr></thead>
            <tbody>
              {playbooks.slice(0, 5).map((p) => (
                <tr key={p.id}>
                  <td>{p.version_name ?? p.id.slice(0, 8)}</td>
                  <td>{p.target_sporting_outcome}</td>
                  <td><span className="ju-badge">{p.status}</span></td>
                  <td>{new Date(p.created_at).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </section>
  )
}
