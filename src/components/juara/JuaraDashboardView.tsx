"use client"

import Link from "next/link"
import { ArrowRight, CheckCircle2, Compass, FileText, Layers3 } from "lucide-react"
import { juaraLabel } from "@/lib/juara/labels"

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

/** The real dashboard presentation, shared by the production page and visual fixtures. */
export default function JuaraDashboardView({
  membership, playbooks, clubState, playbookState, error, loading, onRetry,
}: DashboardViewProps) {
  const visibleMembership = clubState === "ready" ? membership : null
  const hasPlaybook = playbookState === "ready" && playbooks.length > 0

  return (
    <section className="ju-dashboard" aria-label="Ringkasan klub">
      <div className="ju-pagehead">
        <div>
          <h2>Selamat datang{visibleMembership ? `, ${visibleMembership.clubName}` : ""}</h2>
          <p>{loading ? "Memuat ringkasan klub..." : "Pantau arah klub, rencana musim, dan langkah berikutnya dalam satu tempat."}</p>
        </div>
      </div>

      {error && (
        <div className="ju-dashboard-error">
          <p className="ju-error" role="alert">{error}</p>
          {onRetry && (
            <button type="button" className="ju-btn ju-btn-primary" disabled={loading} onClick={onRetry}>
              Coba lagi
            </button>
          )}
        </div>
      )}

      <div className="ju-grid ju-grid-4">
        <div className="ju-card">
          <div className="ju-kpi-label">Klub</div>
          <div className="ju-kpi-value" style={{ fontSize: 22 }}>
            {clubState === "loading" ? "…" : visibleMembership?.clubName ?? "—"}
          </div>
          <div className="ju-kpi-foot">
            {clubState === "unavailable"
              ? "Informasi klub belum tersedia"
              : clubState === "loading"
                ? "Memuat klub…"
                : visibleMembership
                  ? `Peran: ${juaraLabel(visibleMembership.role)}`
                  : "Belum terhubung ke klub"}
          </div>
        </div>

        <div className="ju-card">
          <div className="ju-kpi-label">Kompetisi</div>
          <div className="ju-kpi-value" style={{ fontSize: 22 }}>
            {visibleMembership?.leagueTier ? juaraLabel(visibleMembership.leagueTier) : "—"}
          </div>
          <div className="ju-kpi-foot">
            {clubState === "loading"
              ? "Memuat kompetisi…"
              : clubState === "unavailable"
                ? "Kompetisi belum tersedia"
                : visibleMembership?.leagueTier
                  ? "Kasta kompetisi aktif"
                  : "Kompetisi belum diatur"}
          </div>
        </div>

        <div className="ju-card">
          <div className="ju-kpi-label">Playbook</div>
          <div className="ju-kpi-value">
            {playbookState === "loading" ? "…" : playbookState === "unavailable" ? "—" : playbooks.length}
          </div>
          <div className="ju-kpi-foot">
            {playbookState === "unavailable"
              ? "Daftar dokumen belum tersedia"
              : playbookState === "loading"
                ? "Memuat…"
                : playbooks.length === 0
                  ? "Belum ada playbook tersimpan"
                  : "Dokumen rencana klub"}
          </div>
        </div>

        <div className="ju-card">
          <div className="ju-kpi-label">Kesiapan Musim</div>
          <div className="ju-kpi-value" style={{ fontSize: 22 }}>
            {playbookState === "loading" ? "…" : hasPlaybook ? "Terencana" : "Tahap Awal"}
          </div>
          <div className="ju-kpi-foot">
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{hasPlaybook ? "Siap dibahas bersama direksi" : "Susun arah klub di Visi Klub"}</span>
          </div>
        </div>
      </div>

      <h3 className="ju-section-title">Langkah berikutnya</h3>
      <div className="ju-grid ju-grid-2">
        <Link href="/juara/vision" className="ju-card ju-action-card">
          <div>
            <h3><Compass size={18} aria-hidden="true" /> Susun Visi Klub</h3>
            <p className="ju-inline-note">
              Tetapkan target musim, gaya bermain, komposisi skuad, dan batas belanja dalam 5 langkah praktis. Siap disimpan dan diunduh sebagai PDF rapat direksi.
            </p>
          </div>
          <span className="ju-link" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 14, fontSize: 14 }}>
            Mulai susun <ArrowRight size={15} aria-hidden="true" />
          </span>
        </Link>

        <Link href="/juara/playbooks" className="ju-card ju-action-card">
          <div>
            <h3><Layers3 size={18} aria-hidden="true" /> Arsip Playbook</h3>
            <p className="ju-inline-note">
              Buka kembali rencana resmi klub yang sudah disusun, pantau statusnya, dan unduh salinan PDF kapan saja dibutuhkan.
            </p>
          </div>
          <span className="ju-link" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 14, fontSize: 14 }}>
            Lihat arsip <ArrowRight size={15} aria-hidden="true" />
          </span>
        </Link>
      </div>

      <h3 className="ju-section-title">Playbook terbaru</h3>
      <div className="ju-card">
        {playbookState === "loading" ? (
          <div className="ju-empty" role="status" aria-live="polite">Memuat daftar playbook…</div>
        ) : playbookState === "unavailable" ? (
          <div className="ju-empty" role="alert">
            <FileText size={26} aria-hidden="true" />
            <p>Daftar playbook belum tersedia saat ini. Silakan coba lagi.</p>
          </div>
        ) : playbooks.length === 0 ? (
          <div className="ju-empty">
            <FileText size={26} aria-hidden="true" />
            <p>Belum ada playbook. Susun rencana pertama klub Anda di Visi Klub.</p>
            <Link className="ju-btn ju-btn-primary" href="/juara/vision">Buat playbook pertama</Link>
          </div>
        ) : (
          <div className="ju-dashboard-table" role="region" aria-label="Playbook terbaru, geser untuk melihat seluruh kolom" tabIndex={0}>
            <table className="ju-table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Target</th>
                  <th>Status</th>
                  <th>Dibuat</th>
                </tr>
              </thead>
              <tbody>
                {playbooks.slice(0, 5).map((p) => {
                  const isActive = p.status === "LOCKED_ACTIVE" || p.status === "ACTIVE" || p.status === "FINAL"
                  return (
                    <tr key={p.id}>
                      <td>{p.version_name ?? p.id.slice(0, 8)}</td>
                      <td>{juaraLabel(p.target_sporting_outcome)}</td>
                      <td>
                        <span className={`ju-badge ${isActive ? "ju-badge-active" : ""}`}>
                          {juaraLabel(p.status)}
                        </span>
                      </td>
                      <td>{new Date(p.created_at).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
