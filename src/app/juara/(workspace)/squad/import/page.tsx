"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { FileSpreadsheet, ShieldCheck } from "lucide-react"
import { createRevisionGuard } from "@/lib/juara/w05/request-revision"

type Season = { id: string; label: string }
type Pending = { idempotencyKey: string; seasonId: string; seasonLabel: string; rows: unknown[]; outcome: string; code: string }
type Player = { id: string; full_name: string; date_of_birth: string; source_label: string | null; source_row: number | null; imported_at: string | null }
type CommitResult = { label: string; outcome: string; replay: boolean; savedIds: string[]; count: number; attemptedRpc: number; committedWrites: number }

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
  const [seasons, setSeasons] = useState<Season[]>([])
  const [seasonId, setSeasonId] = useState("")
  const [committing, setCommitting] = useState(false)
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null)
  const [commitError, setCommitError] = useState<string | null>(null)
  const [seasonError, setSeasonError] = useState<string | null>(null)
  const [seasonLoading, setSeasonLoading] = useState(true)
  const [roster, setRoster] = useState<Player[]>([])
  const [rosterError, setRosterError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const revisionRef = useRef(createRevisionGuard())

  const loadSeasons = useCallback(async () => {
    setSeasonLoading(true); setSeasonError(null)
    try {
      const res = await fetch("/api/juara/v1/clubs/seasons", { cache: "no-store" })
      const body = await res.json()
      if (!res.ok || !Array.isArray(body?.seasons)) {
        setSeasonError(res.status === 401 ? "Silakan masuk terlebih dahulu." :
          res.status === 403 ? "Akun belum terhubung ke klub." :
          "Data musim tidak dapat dimuat. Coba lagi.")
        setSeasons([]); setSeasonId(""); return
      }
      const list = body.seasons as Season[]
      setSeasons(list); setSeasonId(list[0]?.id ?? "")
    } catch { setSeasonError("Data musim tidak dapat dimuat. Coba lagi."); setSeasons([]) }
    finally { setSeasonLoading(false) }
  }, [])

  const loadRoster = useCallback(async () => {
    try {
      const res = await fetch("/api/juara/v1/clubs/players", { cache: "no-store" })
      const body = await res.json()
      if (!res.ok || !Array.isArray(body?.players)) { setRosterError("Roster tersimpan tidak dapat dimuat."); return }
      setRoster(body.players as Player[]); setRosterError(null)
    } catch { setRosterError("Roster tersimpan tidak dapat dimuat.") }
  }, [])

  useEffect(() => { void loadSeasons(); void loadRoster() }, [loadSeasons, loadRoster])

  const invalidate = useCallback(() => {
    revisionRef.current.invalidate()
    setPreview(null); setError(null); setStale(true); setLoading(false)
    setCommitResult(null); setCommitError(null)
  }, [])

  const run = useCallback(async () => {
    const token = revisionRef.current.next()
    setLoading(true); setError(null); setPreview(null); setStale(false)
    setCommitResult(null); setCommitError(null)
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

  const commit = useCallback(async () => {
    // A pending UNKNOWN result owns the lifecycle: no new request may be started until it resolves.
    if (pending) return
    if (!preview || !seasonId) return
    const valid = preview.counts.rejected === 0 && preview.counts.quarantined === 0 && preview.rows.length > 0
    if (!valid) return
    const rows = preview.rows.map((r) => ({
      ...(r.data ?? {}), valid: true,
      source_label: preview.season.source_label, source_row: r.source_row,
      birth_quarter: r.derived?.birth_quarter ?? null,
    }))
    await sendCommit({ idempotencyKey: preview.importId, seasonId,
      seasonLabel: season, rows })
  }, [preview, seasonId, season, pending])

  const sendCommit = useCallback(async (req: { idempotencyKey: string; seasonId: string; seasonLabel: string; rows: unknown[] }) => {
    setCommitting(true); setCommitError(null); setCommitResult(null)
    try {
      const res = await fetch("/api/juara/v1/clubs/player-import/commit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: req.idempotencyKey, seasonId: req.seasonId, rows: req.rows }),
      })
      const body = await res.json()
      if (body?.outcome === "UNKNOWN" || body?.code === "COMMIT_UNKNOWN") {
        setPending({ ...req, outcome: "UNKNOWN", code: body.code ?? "COMMIT_UNKNOWN" })
        return
      }
      if (!res.ok) { setCommitError(body?.error ?? "Impor atomik gagal."); return }
      // Clear ONLY the pending request that this response belongs to.
      if (pending && ((body.idempotencyKey ?? body.idempotency_key) === pending.idempotencyKey &&
          (body.seasonId ?? body.season_id) === pending.seasonId)) {
        setPending(null)
      }
      setCommitResult(body as CommitResult)
      if (body.outcome === "COMMITTED" || body.outcome === "REPLAY") void loadRoster()
    } catch {
      setPending({ ...req, outcome: "UNKNOWN", code: "TRANSPORT_UNKNOWN" })
    }
    finally { setCommitting(false) }
  }, [loadRoster, pending])

  return (
    <>
      <div className="ju-pagehead">
        <div>
          <h2>Impor Skuad — Pratinjau & Konfirmasi</h2>
          <p>Pratinjau hanya memvalidasi dan TIDAK menulis data. Tulisan terjadi hanya setelah konfirmasi eksplisit.</p>
        </div>
        <span className="ju-badge"><ShieldCheck size={14} aria-hidden="true" /> {commitResult?.outcome === "COMMITTED" ? "COMMIT_EXECUTED" : "PREVIEW_ONLY"}</span>
      </div>

      {stale && <div className="ju-notice" role="status">Input berubah — pratinjau sebelumnya dibatalkan. Jalankan pratinjau lagi.</div>}
      {loading && <div className="ju-notice" role="status">Memvalidasi berkas sintetis...</div>}
      {error && <div className="ju-error" role="alert">{error}</div>}

      <div className="ju-card">
        <label htmlFor="w05-season" style={{ display: "block", fontSize: 13 }}>Label musim</label>
        <input id="w05-season" value={season} onChange={(e) => { setSeason(e.target.value); invalidate() }} disabled={committing}
          style={{ width: "100%", maxWidth: 220, padding: 8, marginBottom: 12, border: "1px solid #94a3b8", borderRadius: 6 }} />
        <label htmlFor="w05-source" style={{ display: "block", fontSize: 13 }}>Sumber</label>
        <select id="w05-source" value={source} onChange={(e) => { setSource(e.target.value); invalidate() }} disabled={committing}
          style={{ padding: 8, marginBottom: 12, border: "1px solid #94a3b8", borderRadius: 6 }}>
          <option value="TEMPLATE_PRD">TEMPLATE_PRD</option>
          <option value="INPUT_MANUAL_KLUB">INPUT_MANUAL_KLUB</option>
        </select>
        <label htmlFor="w05-season-id" style={{ display: "block", fontSize: 13 }}>Musim klub (otoritatif)</label>
        {seasonError && <div className="ju-error" role="alert" style={{ marginBottom: 12 }}>
          {seasonError} <button type="button" className="ju-btn" onClick={() => void loadSeasons()}>Coba lagi</button>
        </div>}
        <select id="w05-season-id" value={seasonId} onChange={(e) => { setSeasonId(e.target.value); invalidate() }}
          disabled={committing || seasonLoading}
          style={{ padding: 8, marginBottom: 12, border: "1px solid #94a3b8", borderRadius: 6 }}>
          {seasonLoading && <option value="">Memuat musim klub...</option>}
          {!seasonLoading && !seasonError && seasons.length === 0 && <option value="">Tidak ada musim pada klub ini</option>}
          {!seasonLoading && seasonError && <option value="">Musim tidak tersedia</option>}
          {seasons.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <label htmlFor="w05-csv" style={{ display: "block", fontSize: 13 }}>CSV pemain (sintetis)</label>
        <textarea id="w05-csv" value={csv} onChange={(e) => { setCsv(e.target.value); invalidate() }} rows={8} disabled={committing}
          aria-describedby="w05-hint" style={{ width: "100%", boxSizing: "border-box", padding: 10,
            fontFamily: "monospace", border: "1px solid #94a3b8", borderRadius: 6 }} />
        <p id="w05-hint" style={{ fontSize: 12, opacity: 0.75 }}>
          Maksimal 262.144 byte, 2.000 baris, 14 kolom. Kolom finansial/gaji ditolak.
        </p>
        <div className="ju-actions" style={{ marginTop: 12 }}>
          <button type="button" className="ju-btn" disabled={committing} onClick={() => { setCsv(SAMPLE); invalidate() }}>
            <FileSpreadsheet size={14} aria-hidden="true" /> Muat contoh sintetis
          </button>
          <button type="button" className="ju-btn ju-btn-primary" onClick={() => void run()} disabled={loading || committing}>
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
          <div className="ju-actions" style={{ marginTop: 14 }}>
            <button type="button" className="ju-btn ju-btn-primary" disabled={committing || Boolean(pending) || !seasonId ||
              preview.counts.rejected > 0 || preview.counts.quarantined > 0 || preview.rows.length === 0}
              onClick={() => void commit()}>
              {committing ? "Menyimpan atomik..." : "Konfirmasi impor"}
            </button>
            <span style={{ fontSize: 12 }}>
              {preview.counts.rejected > 0 || preview.counts.quarantined > 0
                ? "Impor diblokir: perbaiki berkas dan pratinjau ulang (ALL OR NOTHING)."
                : "Semua baris valid; konfirmasi menulis seluruh baris atau tidak sama sekali."}
            </span>
          </div>
          {commitError && <div className="ju-error" role="alert">{commitError}</div>}
          {commitResult && (
            <div className="ju-notice" role="status" style={{ marginTop: 12 }}>
              <strong>{commitResult.label}</strong> — {commitResult.outcome === "UNKNOWN" ? "hasil tidak diketahui; gunakan retryKey yang sama" : commitResult.replay ? "replay, tanpa tulisan baru" : "baru"} ·
              tersimpan {commitResult.count} · RPC dicoba {commitResult.attemptedRpc} · baris terkomit {commitResult.committedWrites}
              <div style={{ fontSize: 12, wordBreak: "break-all" }}>ID: {commitResult.savedIds.join(", ") || "—"}</div>
            </div>
          )}
        </div>
      )}
      {pending && (
        <div className="ju-error" role="alert" style={{ marginTop: 16, minWidth: 0, overflowWrap: "anywhere" }}>
          <strong>UNKNOWN — {pending.code}</strong>
          <p style={{ fontSize: 12, margin: "6px 0", minWidth: 0, overflowWrap: "anywhere", wordBreak: "break-all" }}>
            Permintaan asli masih belum terselesaikan dan memblokir impor baru:
            kunci {pending.idempotencyKey} · musim {pending.seasonId} ({pending.seasonLabel}) ·
            {pending.rows.length} baris. Edit atau pratinjau berikutnya TIDAK menyelesaikan permintaan ini.
          </p>
          <button type="button" className="ju-btn ju-btn-primary" disabled={committing}
            onClick={() => void sendCommit(pending)}>
            {committing ? "Mencoba ulang..." : "Ulangi permintaan yang sama"}
          </button>
        </div>
      )}

      <div className="ju-card" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Pemain tersimpan (dibaca ulang dari server)</h3>
        {rosterError ? <div className="ju-error" role="alert">{rosterError} <button className="ju-btn" onClick={() => void loadRoster()}>Coba lagi</button></div> :
          roster.length === 0 ? <p style={{ fontSize: 13 }}>Belum ada pemain tersimpan untuk klub ini.</p> : (
            <ul style={{ fontSize: 13 }}>
              {roster.map((p) => <li key={p.id}>{p.full_name} — {p.date_of_birth} · {p.source_label ?? "—"} / baris {p.source_row ?? "—"}</li>)}
            </ul>
          )}
      </div>
    </>
  )
}
