"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { FileSpreadsheet, ShieldCheck, Upload } from "lucide-react"
import { createRevisionGuard } from "@/lib/juara/w05/request-revision"
import { juaraLabel } from "@/lib/juara/labels"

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

const DEFAULT_SEASONS = ["2025/2026", "2026/2027", "2027/2028", "2028/2029"]

const SAMPLE = `full_name,date_of_birth,source_player_id,phv_maturity_stage,is_foreign_quota,is_homegrown_epa
Raka Pratama,2006-03-14,P01,POST_PHV,false,true
Bagas Saputra,2004-08-22,P02,ADULT,false,true
Dimas Nugroho,2005-11-05,P03,POST_PHV,false,false
`

export default function SquadImportPage() {
  const [csv, setCsv] = useState("")
  const [fileName, setFileName] = useState("")
  const [season, setSeason] = useState("2026/2027")
  const [source, setSource] = useState("TEMPLATE_PRD")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [stale, setStale] = useState(false)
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
    setSeasonLoading(true)
    setSeasonError(null)
    try {
      const res = await fetch("/api/juara/v1/clubs/seasons", { cache: "no-store" })
      const body = await res.json()
      if (!res.ok || !Array.isArray(body?.seasons)) {
        setSeasonError(
          res.status === 401
            ? "Silakan masuk terlebih dahulu."
            : res.status === 403
              ? "Akun Anda belum terhubung ke klub."
              : "Daftar musim belum dapat dimuat. Silakan coba lagi."
        )
        setSeasons([])
        setSeasonId("")
        return
      }
      const list = body.seasons as Season[]
      setSeasons(list)
      if (list[0]) {
        setSeasonId(list[0].id)
        setSeason(list[0].label)
      } else {
        setSeasonId("")
      }
    } catch {
      setSeasonError("Daftar musim belum dapat dimuat. Silakan coba lagi.")
      setSeasons([])
    } finally {
      setSeasonLoading(false)
    }
  }, [])

  const loadRoster = useCallback(async () => {
    try {
      const res = await fetch("/api/juara/v1/clubs/players", { cache: "no-store" })
      const body = await res.json()
      if (!res.ok || !Array.isArray(body?.players)) {
        setRosterError("Daftar pemain tersimpan belum dapat dimuat.")
        return
      }
      setRoster(body.players as Player[])
      setRosterError(null)
    } catch {
      setRosterError("Daftar pemain tersimpan belum dapat dimuat.")
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(async () => {
      await Promise.all([loadSeasons(), loadRoster()])
    })
  }, [loadSeasons, loadRoster])

  const invalidate = useCallback(() => {
    revisionRef.current.invalidate()
    setPreview(null)
    setError(null)
    setStale(true)
    setLoading(false)
    setCommitResult(null)
    setCommitError(null)
  }, [])

  const run = useCallback(async () => {
    const token = revisionRef.current.next()
    setLoading(true)
    setError(null)
    setPreview(null)
    setStale(false)
    setCommitResult(null)
    setCommitError(null)
    try {
      const res = await fetch("/api/juara/v1/clubs/players/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, seasonLabel: season, sourceLabel: source }),
      })
      const body = await res.json()
      if (!token.isCurrent()) return
      if (!res.ok) {
        setError(body?.error ?? "Pemeriksaan berkas gagal.")
        return
      }
      setPreview(body as Preview)
    } catch {
      if (token.isCurrent()) setError("Pemeriksaan berkas gagal. Silakan coba lagi.")
    } finally {
      if (token.isCurrent()) setLoading(false)
    }
  }, [csv, season, source])

  const sendCommit = useCallback(
    async (req: { idempotencyKey: string; seasonId: string; seasonLabel: string; rows: unknown[] }) => {
      setCommitting(true)
      setCommitError(null)
      setCommitResult(null)
      try {
        const res = await fetch("/api/juara/v1/clubs/player-import/commit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idempotencyKey: req.idempotencyKey, seasonId: req.seasonId, rows: req.rows }),
        })
        const body = await res.json()
        if (body?.outcome === "UNKNOWN" || body?.code === "COMMIT_UNKNOWN") {
          setPending({ ...req, outcome: "UNKNOWN", code: body.code ?? "COMMIT_UNKNOWN" })
          return
        }
        if (!res.ok) {
          setCommitError(body?.error ?? "Gagal menyimpan daftar pemain.")
          return
        }
        if (
          pending &&
          (body.idempotencyKey ?? body.idempotency_key) === pending.idempotencyKey &&
          (body.seasonId ?? body.season_id) === pending.seasonId
        ) {
          setPending(null)
        }
        setCommitResult(body as CommitResult)
        if (body.outcome === "COMMITTED" || body.outcome === "REPLAY") void loadRoster()
      } catch {
        setPending({ ...req, outcome: "UNKNOWN", code: "TRANSPORT_UNKNOWN" })
      } finally {
        setCommitting(false)
      }
    },
    [loadRoster, pending]
  )

  const commit = useCallback(async () => {
    if (pending) return
    if (!preview || !seasonId) return
    const valid = preview.counts.rejected === 0 && preview.counts.quarantined === 0 && preview.rows.length > 0
    if (!valid) return
    const rows = preview.rows.map((r) => ({
      ...(r.data ?? {}),
      valid: true,
      source_label: preview.season.source_label,
      source_row: r.source_row,
      birth_quarter: r.derived?.birth_quarter ?? null,
    }))
    await sendCommit({
      idempotencyKey: preview.importId,
      seasonId,
      seasonLabel: season,
      rows,
    })
  }, [preview, seasonId, season, pending, sendCommit])

  const seasonLabelOptions = Array.from(new Set([...seasons.map((s) => s.label), ...DEFAULT_SEASONS]))

  function onFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = () => {
      setCsv(typeof reader.result === "string" ? reader.result : "")
      invalidate()
    }
    reader.readAsText(file)
  }

  return (
    <>
      <div className="ju-pagehead">
        <div>
          <h2>Impor Skuad</h2>
          <p>Periksa kelengkapan daftar pemain terlebih dahulu sebelum menyimpan ke skuad klub Anda.</p>
        </div>
        <span className={`ju-badge ${commitResult?.outcome === "COMMITTED" ? "ju-badge-active" : ""}`}>
          <ShieldCheck size={14} aria-hidden="true" />
          {commitResult?.outcome === "COMMITTED" ? "Tersimpan" : "Mode Pratinjau"}
        </span>
      </div>

      {stale && (
        <div className="ju-notice" role="status" style={{ marginBottom: 16 }}>
          Pilihan atau data berubah — klik Periksa Data lagi sebelum menyimpan.
        </div>
      )}
      {loading && (
        <div className="ju-notice" role="status" style={{ marginBottom: 16 }}>
          Memeriksa daftar pemain...
        </div>
      )}
      {error && (
        <div className="ju-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="ju-card">
        <div className="ju-field-grid">
          <div className="ju-param-grid">
            <label htmlFor="squad-season-id" className="ju-field">
              Musim klub aktif
              <select
                id="squad-season-id"
                className="ju-input"
                value={seasonId}
                onChange={(e) => {
                  const nextId = e.target.value
                  setSeasonId(nextId)
                  const matched = seasons.find((s) => s.id === nextId)
                  if (matched) setSeason(matched.label)
                  invalidate()
                }}
                disabled={committing || seasonLoading}
              >
                {seasonLoading && <option value="">Memuat musim klub...</option>}
                {!seasonLoading && !seasonError && seasons.length === 0 && <option value="">Belum ada musim terdaftar</option>}
                {!seasonLoading && seasonError && <option value="">Musim belum tersedia</option>}
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="squad-season-label" className="ju-field">
              Periode musim
              <select
                id="squad-season-label"
                className="ju-input"
                value={season}
                onChange={(e) => {
                  setSeason(e.target.value)
                  invalidate()
                }}
                disabled={committing}
              >
                {seasonLabelOptions.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="squad-source" className="ju-field">
              Sumber daftar pemain
              <select
                id="squad-source"
                className="ju-input"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value)
                  invalidate()
                }}
                disabled={committing}
              >
                <option value="TEMPLATE_PRD">{juaraLabel("TEMPLATE_PRD")}</option>
                <option value="INPUT_MANUAL_KLUB">{juaraLabel("INPUT_MANUAL_KLUB")}</option>
              </select>
            </label>
          </div>

          {seasonError && (
            <div className="ju-error" role="alert" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span>{seasonError}</span>
              <button type="button" className="ju-btn" onClick={() => void loadSeasons()}>
                Coba lagi
              </button>
            </div>
          )}

          <div className="ju-field">
            <span>Berkas CSV daftar pemain</span>
            <div className="ju-actions">
              <label className="ju-upload-pick">
                <Upload size={16} aria-hidden="true" />
                <span>{fileName ? `Berkas: ${fileName}` : "Pilih berkas CSV"}</span>
                <input type="file" accept=".csv,text/csv" onChange={onFileSelect} disabled={committing} />
              </label>
              <button
                type="button"
                className="ju-btn"
                disabled={committing}
                onClick={() => {
                  setFileName("contoh-skuad.csv")
                  setCsv(SAMPLE)
                  invalidate()
                }}
              >
                <FileSpreadsheet size={15} aria-hidden="true" /> Muat contoh data
              </button>
            </div>
          </div>

          <label htmlFor="squad-csv" className="ju-field">
            Pratinjau isi CSV
            <textarea
              id="squad-csv"
              className="ju-input"
              value={csv}
              onChange={(e) => {
                setCsv(e.target.value)
                invalidate()
              }}
              rows={7}
              disabled={committing}
              aria-describedby="squad-csv-hint"
              style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 }}
              placeholder="Pilih berkas CSV di atas atau tempel data pemain di sini..."
            />
            <span id="squad-csv-hint" className="ju-inline-note">
              Maksimal 2.000 pemain dan 14 kolom per unggahan. Kolom gaji tidak diperlukan di sini.
            </span>
          </label>

          <div className="ju-actions">
            <button
              type="button"
              className="ju-btn ju-btn-primary"
              onClick={() => void run()}
              disabled={loading || committing || !csv.trim()}
            >
              {loading ? "Memeriksa..." : "Periksa Data"}
            </button>
          </div>
        </div>
      </div>

      {preview && (
        <div className="ju-card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>Hasil Pemeriksaan — Musim {preview.season.season_label}</h3>
          <p className="ju-inline-note" style={{ marginTop: 0 }}>
            Data belum disimpan. Periksa ringkasan di bawah sebelum konfirmasi.
          </p>
          <p style={{ fontSize: 14 }}>
            Diterima <strong>{preview.counts.accepted}</strong> · Ditolak <strong>{preview.counts.rejected}</strong> ·
            Perlu ditinjau <strong>{preview.counts.quarantined}</strong> · Duplikat <strong>{preview.counts.duplicateInFile}</strong>
          </p>
          <div role="region" aria-label="Tabel pemeriksaan daftar pemain" tabIndex={0} style={{ overflowX: "auto" }}>
            <table className="ju-table" style={{ minWidth: 580 }}>
              <thead>
                <tr>
                  <th>Baris</th>
                  <th>Status</th>
                  <th>Nama pemain</th>
                  <th>Tanggal lahir</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 100).map((r, i) => (
                  <tr key={`${r.source_row}-${i}`}>
                    <td>{r.source_row}</td>
                    <td>
                      <span className={`ju-badge ${r.status === "ACCEPTED" ? "ju-badge-active" : ""}`}>
                        {juaraLabel(r.status)}
                      </span>
                    </td>
                    <td>{r.data?.full_name ?? "—"}</td>
                    <td>{r.data?.date_of_birth ?? "—"}</td>
                    <td>{r.message ?? r.derived?.birth_quarter ?? "Siap disimpan"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.diagnosticsTruncated > 0 && (
            <p className="ju-inline-note" style={{ marginTop: 10 }}>
              Terdapat {preview.diagnosticsTruncated} catatan tambahan yang diringkas.
            </p>
          )}
          <div className="ju-actions" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="ju-btn ju-btn-primary"
              disabled={
                committing ||
                Boolean(pending) ||
                !seasonId ||
                preview.counts.rejected > 0 ||
                preview.counts.quarantined > 0 ||
                preview.rows.length === 0
              }
              onClick={() => void commit()}
            >
              {committing ? "Menyimpan..." : "Konfirmasi & Simpan Skuad"}
            </button>
            <span className="ju-inline-note">
              {preview.counts.rejected > 0 || preview.counts.quarantined > 0
                ? "Perbaiki baris yang ditolak atau perlu ditinjau terlebih dahulu, lalu periksa ulang."
                : "Semua baris siap disimpan ke daftar pemain klub Anda."}
            </span>
          </div>
          {commitError && (
            <div className="ju-error" role="alert" style={{ marginTop: 12 }}>
              {commitError}
            </div>
          )}
          {commitResult && (
            <div className="ju-notice" role="status" style={{ marginTop: 12 }}>
              <strong>{juaraLabel(commitResult.outcome)}</strong> — Berhasil menyimpan {commitResult.count} pemain ke daftar skuad klub.
            </div>
          )}
        </div>
      )}

      {pending && (
        <div className="ju-error" role="alert" style={{ marginTop: 16 }}>
          <strong>Menunggu konfirmasi penyimpanan</strong>
          <p className="ju-inline-note" style={{ margin: "6px 0 12px", color: "inherit" }}>
            Penyimpanan sebelumnya untuk musim {pending.seasonLabel} ({pending.rows.length} pemain) belum mendapat balasan pasti.
            Klik tombol di bawah untuk memastikan data tersimpan tanpa duplikasi.
          </p>
          <button type="button" className="ju-btn ju-btn-primary" disabled={committing} onClick={() => void sendCommit(pending)}>
            {committing ? "Memastikan..." : "Lanjutkan Penyimpanan"}
          </button>
        </div>
      )}

      <div className="ju-card" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Pemain tersimpan ({roster.length})</h3>
        {rosterError ? (
          <div className="ju-error" role="alert" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span>{rosterError}</span>
            <button type="button" className="ju-btn" onClick={() => void loadRoster()}>
              Coba lagi
            </button>
          </div>
        ) : roster.length === 0 ? (
          <p className="ju-inline-note" style={{ margin: 0 }}>
            Belum ada pemain tersimpan untuk klub ini.
          </p>
        ) : (
          <ul style={{ fontSize: 14, paddingLeft: 18, margin: 0, display: "grid", gap: 6 }}>
            {roster.map((p) => (
              <li key={p.id}>
                <strong>{p.full_name}</strong> — {p.date_of_birth} · {juaraLabel(p.source_label)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
