"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { Download, FileText, Plus } from "lucide-react"
import { loadArchive, type ArchiveMembership, type ArchivePlaybook, type ArchiveStatus } from "@/lib/juara/archive-loader"
import { createLatestGuard } from "@/lib/juara/latest-request"
import { juaraLabel } from "@/lib/juara/labels"

type SavedDetail = {
  id: string
  source: string
  versionName: string
  horizonYears: number
  targetOutcome: string
  tacticalDna: string
  baseFormation: string
  philosophy: { star: number; competitive: number; academy: number }
  scrMax: number
  equity?: number | null
  createdAt: string
}
type CurrentContext = { label: string; note: string; leagueTier: string }

function formatRupiah(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—"
  return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value)}`
}

export default function PlaybookListPage() {
  const [membership, setMembership] = useState<ArchiveMembership | null>(null)
  const [playbooks, setPlaybooks] = useState<ArchivePlaybook[]>([])
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<ArchiveStatus | "loading">("loading")
  const [detail, setDetail] = useState<SavedDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [currentContext, setCurrentContext] = useState<CurrentContext | null>(null)
  const [exportingId, setExportingId] = useState<string | null>(null)
  const guardRef = useRef(createLatestGuard())
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setStatus("loading")
    // Reset stale membership/list before a fresh load so an error cannot leave an old archive visible.
    setMembership(null)
    setPlaybooks([])
    const state = await loadArchive(fetch)
    setMembership(state.membership)
    setPlaybooks(state.playbooks)
    setError(state.error)
    setStatus(state.status)
  }, [])

  const openSaved = useCallback(async (id: string) => {
    const token = guardRef.current.next()
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setDetailLoading(true)
    setDetailError(null)
    setDetail(null)
    setCurrentContext(null)
    try {
      const res = await fetch(`/api/juara/v1/playbooks/${encodeURIComponent(id)}`, {
        cache: "no-store",
        signal: controller.signal,
      })
      const body = await res.json()
      if (!token.isCurrent()) return
      if (!res.ok) {
        setDetailError(body?.error ?? "Playbook tersimpan belum dapat dibuka.")
        return
      }
      setDetail(body.snapshot as SavedDetail)
      setCurrentContext(body.currentClubContext as CurrentContext)
    } catch {
      if (controller.signal.aborted || !token.isCurrent()) return
      setDetailError("Gagal membuka detail playbook.")
    } finally {
      if (token.isCurrent()) setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(async () => {
      await load()
      const id = new URLSearchParams(window.location.search).get("id")
      if (id && /^[0-9a-f-]{36}$/i.test(id)) await openSaved(id)
    })
    return () => abortRef.current?.abort()
  }, [load, openSaved])

  const downloadSaved = useCallback(async (id: string) => {
    setExportingId(id)
    try {
      const res = await fetch(`/api/juara/v1/playbooks/${encodeURIComponent(id)}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
      if (!res.ok) {
        const body = await res.json()
        setDetailError(body?.error ?? "Gagal menyiapkan PDF playbook.")
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `stadione-juara-playbook-${id.slice(0, 8)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      setDetailError("Gagal mengunduh PDF playbook.")
    } finally {
      setExportingId(null)
    }
  }, [])

  return (
    <>
      <div className="ju-pagehead">
        <div>
          <h2>Arsip Playbook</h2>
          <p>Daftar rencana resmi yang tersimpan untuk {membership?.clubName ?? "klub Anda"}.</p>
        </div>
        <Link className="ju-btn ju-btn-primary" href="/juara/vision">
          <Plus size={16} aria-hidden="true" /> Buat playbook
        </Link>
      </div>

      {(error || detailError) && (
        <div className="ju-error" role="alert" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
          <span>{error ?? detailError}</span>
          {error && <button type="button" className="ju-btn" onClick={() => void load()}>Coba lagi</button>}
        </div>
      )}

      <div className="ju-card">
        {status === "loading" ? (
          <div className="ju-empty" role="status">Memuat arsip playbook...</div>
        ) : status === "unauthorized" ? (
          <div className="ju-empty" role="alert">
            <FileText size={28} aria-hidden="true" />
            <p>Silakan masuk terlebih dahulu untuk melihat arsip playbook klub Anda.</p>
          </div>
        ) : status === "no_club" ? (
          <div className="ju-empty" role="status">
            <FileText size={28} aria-hidden="true" />
            <p>Akun Anda belum terhubung ke klub mana pun.</p>
          </div>
        ) : status === "unavailable" ? (
          <div className="ju-empty">
            <FileText size={28} aria-hidden="true" />
            <p>Arsip playbook belum bisa dimuat saat ini. Silakan coba lagi.</p>
            <button type="button" className="ju-btn ju-btn-primary" onClick={() => void load()}>Coba lagi</button>
          </div>
        ) : status === "empty" ? (
          <div className="ju-empty">
            <FileText size={28} aria-hidden="true" />
            <p>Belum ada playbook tersimpan untuk klub Anda.</p>
            <Link className="ju-btn ju-btn-primary" href="/juara/vision">Buat playbook pertama</Link>
          </div>
        ) : (
          <div role="region" aria-label="Tabel arsip playbook — gulir horizontal untuk melihat aksi" tabIndex={0} style={{ overflowX: "auto" }}>
            <table className="ju-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Target</th>
                  <th>Horizon</th>
                  <th>Status</th>
                  <th>Dibuat</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {playbooks.map((p) => {
                  const isActive = p.status === "LOCKED_ACTIVE" || p.status === "ACTIVE" || p.status === "FINAL"
                  return (
                    <tr key={p.id}>
                      <td><strong>{p.version_name ?? p.id.slice(0, 8)}</strong></td>
                      <td>{juaraLabel(p.target_sporting_outcome)}</td>
                      <td>{p.horizon_years} tahun</td>
                      <td>
                        <span className={`ju-badge ${isActive ? "ju-badge-active" : ""}`}>
                          {juaraLabel(p.status)}
                        </span>
                      </td>
                      <td>{new Date(p.created_at).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
                      <td>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="button" className="ju-btn" onClick={() => void openSaved(p.id)}>
                            Lihat
                          </button>
                          <button
                            type="button"
                            className="ju-btn"
                            disabled={exportingId === p.id}
                            onClick={() => void downloadSaved(p.id)}
                            aria-label={`Unduh PDF ${p.version_name ?? p.id.slice(0, 8)}`}
                          >
                            <Download size={15} aria-hidden="true" />
                            {exportingId === p.id ? "Menyiapkan..." : "Unduh PDF"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailLoading && <div className="ju-card" style={{ marginTop: 16 }} role="status">Membuka detail playbook...</div>}

      {currentContext && (
        <div className="ju-card" style={{ marginTop: 16 }}>
          <p className="ju-inline-note" style={{ margin: 0 }}>
            <strong>Kondisi klub saat ini:</strong> Kompetisi {juaraLabel(currentContext.leagueTier)}.
            {" "}Salinan playbook di bawah mencerminkan keputusan saat dokumen disimpan.
          </p>
        </div>
      )}

      {detail && (
        <div className="ju-card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>{detail.versionName}</h3>
          <p className="ju-inline-note" style={{ marginTop: 0, marginBottom: 16 }}>
            Salinan resmi dari arsip klub — isi dokumen ini tetap terjaga meski draf visi diubah.
          </p>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, margin: 0 }}>
            <div><dt className="ju-kpi-label">Target prestasi</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{juaraLabel(detail.targetOutcome)}</dd></div>
            <div><dt className="ju-kpi-label">Gaya bermain</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{juaraLabel(detail.tacticalDna)}</dd></div>
            <div><dt className="ju-kpi-label">Formasi</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{detail.baseFormation || "Otomatis"}</dd></div>
            <div><dt className="ju-kpi-label">Horizon</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{detail.horizonYears} tahun</dd></div>
            <div><dt className="ju-kpi-label">Komposisi skuad</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{detail.philosophy.star}% Bintang · {detail.philosophy.competitive}% Inti · {detail.philosophy.academy}% Akademi</dd></div>
            <div><dt className="ju-kpi-label">Batas biaya skuad</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{detail.scrMax}%</dd></div>
            {"equity" in detail && (
              <div><dt className="ju-kpi-label">Modal pemilik</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{formatRupiah(detail.equity)}</dd></div>
            )}
            <div><dt className="ju-kpi-label">Tanggal simpan</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{new Date(detail.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</dd></div>
          </dl>
        </div>
      )}
    </>
  )
}
