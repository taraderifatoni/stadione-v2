"use client"

import { useCallback, useRef, useState } from "react"
import { FileSpreadsheet, ShieldCheck } from "lucide-react"
import { createRevisionGuard } from "@/lib/juara/w05/request-revision"

type PreviewRow = {
  source_row: number
  status: "ACCEPTED" | "REJECTED" | "QUARANTINED"
  code?: string
  message?: string
  data?: { full_name?: string; date_of_birth?: string; source_player_id?: string | null }
  derived?: { birth_quarter?: string }
}
type Preview = {
  label: string
  note: string
  writes: number
  importId: string
  season: { season_label: string; source_label: string; verified?: boolean }
  context: {
    season: { source: string; verified: boolean; note: string }
    existingKeys: { source: string; verified: boolean; note: string }
  }
  counts: { accepted: number; rejected: number; quarantined: number; duplicateInFile: number }
  rows: PreviewRow[]
  diagnostics: PreviewRow[]
  diagnosticsTruncated: number
}

const SAMPLE = `full_name,date_of_birth,source_player_id,phv_maturity_stage,is_foreign_quota,is_homegrown_epa
Jane Doe,2010-01-01,S1,POST_PHV,false,false
"Doe, John",2011-05-12,S2,CIRCA_PHV,false,true
Same Name,2010-01-01,S3,ADULT,false,false
Same Name,2010-01-01,S4,ADULT,false,false
`

export default function SquadImportPage() {
  const [csv, setCsv] = useState("")
  const [season, setSeason] = useState("2026/2027")
  const [source, setSource] = useState("TEMPLATE_PRD")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [stale, setStale] = useState(false)
  const [regionFocus, setRegionFocus] = useState(false)
  const revisionRef = useRef(createRevisionGuard())

  const invalidate = useCallback(() => {
    revisionRef.current.invalidate()
    setPreview(null); setError(null); setStale(true); setLoading(false)
  }, [])

  const run = useCallback(async () => {
    const token = revisionRef.current.next()
    setLoading(true); setError(null); setPreview(null); setStale(false)
    try {
      const res = await fetch("/api/juara/v1/clubs/players/preview", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, seasonLabel: season, sourceLabel: source }),
      })
      const body = await res.json()
      if (!token.isCurrent()) return
      if (!res.ok) { setError(body?.error ?? "Pratinjau gagal."); return }
      setPreview(body as Preview)
    } catch {
      if (token.isCurrent()) setError("Pratinjau gagal. Coba lagi.")
    } finally {
      if (token.isCurrent()) setLoading(false)
    }
  }, [csv, season, source])

  return (
    <>
      <div className="ju-pagehead">
        <div>
          <h2>Impor Skuad — Pratinjau Sintetis</h2>
          <p>Validasi CSV tanpa menulis data. Hasil selalu diberi label PREVIEW_ONLY.</p>
        </div>
        <span className="ju-badge"><ShieldCheck size={14} aria-hidden="true" /> PREVIEW_ONLY</span>
      </div>

      {stale && <div className="ju-notice" role="status">Input berubah — pratinjau sebelumnya dibatalkan. Jalankan pratinjau lagi.</div>}
      {loading && <div className="ju-notice" role="status">Memvalidasi berkas sintetis...</div>}
      {error && <div className="ju-error" role="alert">{error}</div>}

      <div className="ju-card">
        <label htmlFor="w05-season" style={{ display: "block", fontSize: 13 }}>Label musim</label>
        <input id="w05-season" value={season} onChange={(e) => { setSeason(e.target.value); invalidate() }}
          style={{ width: "100%", maxWidth: 220, padding: 8, marginBottom: 12, border: "1px solid #94a3b8", borderRadius: 6 }} />
        <label htmlFor="w05-source" style={{ display: "block", fontSize: 13 }}>Sumber</label>
        <select id="w05-source" value={source} onChange={(e) => { setSource(e.target.value); invalidate() }}
          style={{ padding: 8, marginBottom: 12, border: "1px solid #94a3b8", borderRadius: 6 }}>
          <option value="TEMPLATE_PRD">TEMPLATE_PRD</option>
          <option value="INPUT_MANUAL_KLUB">INPUT_MANUAL_KLUB</option>
        </select>
        <label htmlFor="w05-csv" style={{ display: "block", fontSize: 13 }}>CSV pemain (sintetis)</label>
        <textarea id="w05-csv" value={csv} onChange={(e) => { setCsv(e.target.value); invalidate() }} rows={8}
          aria-describedby="w05-hint" style={{ width: "100%", boxSizing: "border-box", padding: 10,
            fontFamily: "monospace", border: "1px solid #94a3b8", borderRadius: 6 }} />
        <p id="w05-hint" style={{ fontSize: 12, opacity: 0.75 }}>
          Maksimal 262.144 byte, 2.000 baris, 14 kolom. Kolom finansial/gaji ditolak.
        </p>
        <div className="ju-actions" style={{ marginTop: 12 }}>
          <button type="button" className="ju-btn" onClick={() => { setCsv(SAMPLE); invalidate() }}>
            <FileSpreadsheet size={14} aria-hidden="true" /> Muat contoh sintetis
          </button>
          <button type="button" className="ju-btn ju-btn-primary" onClick={() => void run()} disabled={loading}>
            {loading ? "Memvalidasi..." : "Pratinjau"}
          </button>
        </div>
      </div>

      {preview && (
        <div className="ju-card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>{preview.label} — {preview.season.season_label}</h3>
          <p style={{ fontSize: 12 }}>{preview.note} Tidak ada penulisan data (writes={preview.writes}).</p>
          <p style={{ fontSize: 13 }}>
            Diterima <strong>{preview.counts.accepted}</strong> · Ditolak <strong>{preview.counts.rejected}</strong> ·
            Karantina <strong>{preview.counts.quarantined}</strong> · Duplikat dalam berkas <strong>{preview.counts.duplicateInFile}</strong>
          </p>
          <p style={{ fontSize: 12, opacity: 0.75, wordBreak: "break-all", maxWidth: "100%" }}>import_id: {preview.importId}</p>
          <p style={{ fontSize: 12 }}>Baris pratinjau ditampilkan maksimal 100; sisanya hanya tercatat sebagai counts/diagnostics.</p>
          <div role="region" aria-label="Tabel baris pratinjau CSV — gulir horizontal" tabIndex={0}
            onFocus={() => setRegionFocus(true)} onBlur={() => setRegionFocus(false)}
            style={{ overflowX: "auto", outline: regionFocus ? "3px solid #2563eb" : "none", outlineOffset: 2 }}>
            <table className="ju-table" style={{ minWidth: 620 }}>
              <thead><tr><th>Baris</th><th>Status</th><th>Nama</th><th>Tanggal lahir</th><th>Kode</th><th>Catatan</th></tr></thead>
              <tbody>
                {preview.rows.slice(0, 100).map((r, i) => (
                  <tr key={`${r.source_row}-${i}`}>
                    <td>{r.source_row}</td><td>{r.status}</td>
                    <td>{r.data?.full_name ?? "—"}</td><td>{r.data?.date_of_birth ?? "—"}</td>
                    <td>{r.code ?? "—"}</td><td>{r.message ?? r.derived?.birth_quarter ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.diagnosticsTruncated > 0 && (
            <p style={{ fontSize: 12 }}>DIAGNOSTICS_TRUNCATED: {preview.diagnosticsTruncated} diagnostik tidak ditampilkan.</p>
          )}
          <p style={{ fontSize: 12, opacity: 0.75 }}>Konteks: {preview.context.season.source} (musim tidak diverifikasi); {preview.context.existingKeys.source} (roster existing tidak diverifikasi). import_id adalah PREVIEW_FINGERPRINT, bukan token commit.</p>
        </div>
      )}
    </>
  )
}
