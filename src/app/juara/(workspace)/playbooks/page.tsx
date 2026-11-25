"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { Download, FileText, Plus } from "lucide-react"

type Membership = { clubId: string; role: string; clubName: string } | null
type Playbook = {
  id: string
  version_name: string | null
  horizon_years: number
  target_sporting_outcome: string
  tactical_dna_type: string
  status: string
  created_at: string
}
type SavedDetail = {
  id: string
  source: string
  versionName: string
  horizonYears: number
  targetOutcome: string
  tacticalDna: string
  baseFormation: string
  leagueTier: string
  philosophy: { star: number; competitive: number; academy: number }
  scrMax: number
  equity?: number | null
  createdAt: string
}

export default function PlaybookListPage() {
  const [loading, setLoading] = useState(true)
  const [membership, setMembership] = useState<Membership>(null)
  const [playbooks, setPlaybooks] = useState<Playbook[]>([])
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<SavedDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [exportingId, setExportingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const me = await fetch("/api/juara/v1/clubs/me", { cache: "no-store" })
      if (me.status === 401) {
        setError("Silakan masuk terlebih dahulu.")
        return
      }
      const meBody = await me.json()
      const m = meBody.membership ?? null
      setMembership(m)
      if (m) {
        const pb = await fetch("/api/juara/v1/playbooks", { cache: "no-store" })
        const pbBody = await pb.json()
        setPlaybooks(pbBody.playbooks ?? [])
      }
    } catch {
      setError("Gagal memuat data.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  const openSaved = useCallback(async (id: string) => {
    setDetailLoading(true)
    setDetailError(null)
    setDetail(null)
    try {
      const res = await fetch(`/api/juara/v1/playbooks/${encodeURIComponent(id)}`, { cache: "no-store" })
      const body = await res.json()
      if (!res.ok) {
        setDetailError(body?.error ?? "Playbook tersimpan tidak dapat dibuka.")
        return
      }
      setDetail(body.snapshot as SavedDetail)
    } catch {
      setDetailError("Gagal membuka playbook tersimpan.")
    } finally {
      setDetailLoading(false)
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

      {error && <div className="ju-error" role="alert">{error}</div>}
      {detailError && <div className="ju-error" role="alert">{detailError}</div>}

      <div className="ju-card">
        {loading ? (
          <div className="ju-empty" role="status">Memuat arsip...</div>
        ) : playbooks.length === 0 ? (
          <div className="ju-empty">
            <FileText size={28} aria-hidden="true" />
            <p>Belum ada playbook tersimpan.</p>
            <Link className="ju-btn ju-btn-primary" href="/juara/vision">Buat playbook pertama</Link>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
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
      {detail && (
        <div className="ju-card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>{detail.versionName}</h3>
          <p style={{ fontSize: 12, opacity: 0.75 }}>{detail.source} — isi dari arsip tersimpan, bukan draft wizard saat ini.</p>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>ID tersimpan</dt><dd>{detail.id}</dd></div>
            <div><dt style={{ opacity: 0.7, fontSize: 12 }}>Liga</dt><dd>{detail.leagueTier}</dd></div>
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
