"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { Download, FileText, Plus } from "lucide-react"
import { loadArchive, type ArchiveMembership, type ArchivePlaybook, type ArchiveStatus } from "@/lib/juara/archive-loader"
import { createLatestGuard } from "@/lib/juara/latest-request"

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

export default function PlaybookListPage() {
  const [loading, setLoading] = useState(true)
  const [membership, setMembership] = useState<ArchiveMembership | null>(null)
  const [playbooks, setPlaybooks] = useState<ArchivePlaybook[]>([])
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [status, setStatus] = useState<ArchiveStatus | "loading">("loading")
  const [detail, setDetail] = useState<SavedDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [currentContext, setCurrentContext] = useState<CurrentContext | null>(null)
  const [exportingId, setExportingId] = useState<string | null>(null)
  const guardRef = useRef(createLatestGuard())
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    setUnavailable(false)
    setStatus("loading")
    // Reset stale membership/list before a fresh load so an error cannot leave an old archive visible.
    setMembership(null)
    setPlaybooks([])
    const state = await loadArchive(fetch)
    setMembership(state.membership)
    setPlaybooks(state.playbooks)
    setError(state.error)
    setUnavailable(state.unavailable)
    setStatus(state.status)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(async () => {
      await load()
      const id = new URLSearchParams(window.location.search).get("id")
      if (id && /^[0-9a-f-]{36}$/i.test(id)) await openSaved(id)
    })
    return () => abortRef.current?.abort()
  }, [load])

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
        cache: "no-store", signal: controller.signal,
      })
      const body = await res.json()
      if (!token.isCurrent()) return
      if (!res.ok) {
        setDetailError(body?.error ?? "Playbook tersimpan tidak dapat dibuka.")
        return
      }
      setDetail(body.snapshot as SavedDetail)
      setCurrentContext(body.currentClubContext as CurrentContext)
    } catch (e) {
      if (controller.signal.aborted || !token.isCurrent()) return
      setDetailError("Gagal membuka playbook tersimpan.")
    } finally {
      if (token.isCurrent()) setDetailLoading(false)
    }
  }, [])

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
        setDetailError(body?.error ?? "Gagal menyiapkan PDF dari arsip.")
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `juara-playbook-${id.slice(0, 8)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      setDetailError("Gagal mengunduh PDF dari arsip.")
    } finally {
      setExportingId(null)
    }
  }, [])

  return (
    <>
      <div className="ju-pagehead" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div>
          <h2>Arsip Playbook</h2>
          <p>Playbook yang tersimpan untuk {membership?.clubName ?? "klub Anda"}.</p>
        </div>
        <Link className="ju-btn ju-btn-primary" href="/juara/vision"><Plus size={15} aria-hidden="true" /> Buat playbook</Link>
      </div>

      {(error || detailError) && (
        <div className="ju-error" role="alert" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span>{error ?? detailError}</span>
          {error && <button type="button" className="ju-btn" onClick={() => void load()}>Coba lagi</button>}
        </div>
      )}

      <div className="ju-card">
        {status === "loading" ? (
          <div className="ju-empty" role="status">Memuat arsip...</div>
        ) : status === "unauthorized" ? (
          <div className="ju-empty" role="alert">
            <FileText size={28} aria-hidden="true" />
            <p>Silakan masuk terlebih dahulu. Arsip tidak ditampilkan.</p>
          </div>
        ) : status === "no_club" ? (
          <div className="ju-empty" role="status">
            <FileText size={28} aria-hidden="true" />
            <p>Akun belum terhubung ke klub. Ini berbeda dari arsip kosong.</p>
          </div>
        ) : status === "unavailable" ? (
          <div className="ju-empty">
            <FileText size={28} aria-hidden="true" />
            <p>Arsip tidak dapat dimuat. Status ini berbeda dari arsip kosong.</p>
            <button type="button" className="ju-btn ju-btn-primary" onClick={() => void load()}>Coba lagi</button>
          </div>
        ) : status === "empty" ? (
          <div className="ju-empty">
            <FileText size={28} aria-hidden="true" />
            <p>Belum ada playbook tersimpan.</p>
            <Link className="ju-btn ju-btn-primary" href="/juara/vision">Buat playbook pertama</Link>
          </div>
        ) : (
          <div role="region" aria-label="Tabel arsip playbook — gulir horizontal untuk melihat aksi" tabIndex={0}
            style={{ overflowX: "auto" }}>
            <table className="ju-table" style={{ minWidth: 620 }}>
              <thead>
                <tr><th>Nama</th><th>Target</th><th>Horizon</th><th>Status</th><th>Dibuat</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                {playbooks.map((p) => (
                  <tr key={p.id}>
                    <td>{p.version_name ?? p.id.slice(0, 8)}</td>
                    <td>{p.target_sporting_outcome}</td>
                    <td>{p.horizon_years} tahun</td>
                    <td><span className={`ju-badge ${p.status === "LOCKED_ACTIVE" ? "ju-badge-active" : ""}`}>{p.status}</span></td>
                    <td>{new Date(p.created_at).toLocaleDateString("id-ID")}</td>
                    <td>
                      <span style={{ display: "block", fontSize: 11, opacity: 0.75, marginBottom: 4 }}>
                        {p.version_name ?? p.id.slice(0, 8)}
                      </span>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button type="button" className="ju-btn" onClick={() => void openSaved(p.id)}>Buka</button>
                        <button type="button" className="ju-btn" disabled={exportingId === p.id}
                          onClick={() => void downloadSaved(p.id)} aria-label={`Unduh PDF ${p.id.slice(0, 8)}`}>
                          <Download size={14} aria-hidden="true" /> {exportingId === p.id ? "Menyiapkan..." : "Unduh PDF"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailLoading && <div className="ju-card" role="status">Membuka snapshot tersimpan...</div>}
      {currentContext && (
        <div className="ju-card" style={{ marginTop: 16, borderStyle: "dashed" }}>
          <p style={{ fontSize: 12, margin: 0 }}><strong>{currentContext.label}</strong> — {currentContext.note}</p>
          <p style={{ margin: "6px 0 0", fontSize: 13 }}>Liga klub saat ini: {currentContext.leagueTier} (bukan bagian dari snapshot tersimpan).</p>
        </div>
      )}
      {detail && (
        <div className="ju-card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>{detail.versionName}</h3>
          <p style={{ fontSize: 12, opacity: 0.75 }}>SAVED_SNAPSHOT — isi dari arsip tersimpan, bukan draft wizard atau konfigurasi klub saat ini.</p>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>ID tersimpan</dt><dd>{detail.id}</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Target</dt><dd>{detail.targetOutcome}</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>DNA</dt><dd>{detail.tacticalDna}</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Formasi</dt><dd>{detail.baseFormation || "Otomatis"}</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Horizon</dt><dd>{detail.horizonYears} tahun</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Filosofi (Bintang/Prime/Akademi)</dt><dd>{detail.philosophy.star}% / {detail.philosophy.competitive}% / {detail.philosophy.academy}%</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Ambang SCR</dt><dd>{detail.scrMax}%</dd></div>
            {"equity" in detail && <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Equity tersimpan</dt><dd>{detail.equity}</dd></div>}
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Dibuat</dt><dd>{new Date(detail.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</dd></div>
          </dl>
        </div>
      )}
    </>
  )
}
