"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { createRevisionGuard } from "@/lib/juara/w05/request-revision"

type CoverageCell = { role: string; depth: string; playerId: string | null; playerName: string | null }
type Row = {
  id: string; full_name: string; date_of_birth: string; primary_role: string | null
  secondary_role: string | null; current_ability_grade: string | null
  academy_readiness_index: number | null; source_label: string | null; source_row: number | null
  imported_at: string | null; role: string; depth: string | null; fit: string
}
type View = {
  label: string; headcount: number; coverageSlots: number; roleGroups: CoverageCell[]
  gaps: Array<{ role: string; depth: string }>; ungrouped: number
  ageMatrix: Array<{ bracket: string; percent: number; slots: number }>
  gradeQuota: Record<string, [number, number]>
  rows: Row[]; filters: { role: string; depth: string; source: string }
  season: { source: string; verified: boolean; clubId: string; note?: string }
  targetSource?: string; sourceNote: string; truncated?: boolean
}

const ROLES = ["GK", "RCB", "LCB", "RB", "LB", "CDM", "RCM", "LCM", "RW", "LW", "ST"]
const DEPTHS = ["STARTER", "BACKUP", "U21_SHADOW"]

export default function SquadPage() {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState("ALL")
  const [depth, setDepth] = useState("ALL")
  const [source, setSource] = useState("ALL")
  const [focus, setFocus] = useState(false)
  const [selected, setSelected] = useState("")
  const guardRef = useRef(createRevisionGuard())

  const load = useCallback(async () => {
    const token = guardRef.current.next()
    setLoading(true); setError(null); setView(null)
    try {
      const params = new URLSearchParams(window.location.search)
      const r = params.get("role") ?? "ALL", d = params.get("depth") ?? "ALL", s = params.get("source") ?? "ALL"
      setRole(r); setDepth(d); setSource(s); setSelected(params.get("player") ?? "")
      const res = await fetch(`/api/juara/v1/clubs/squad?role=${encodeURIComponent(r)}&depth=${encodeURIComponent(d)}&source=${encodeURIComponent(s)}`,
        { cache: "no-store" })
      const body = await res.json()
      if (!token.isCurrent()) return
      if (!res.ok || !Array.isArray(body?.rows) || typeof body?.headcount !== "number") {
        setError(body?.error ?? "Data skuad tidak dapat dimuat."); setView(null); return
      }
      setView(body as View)
    } catch {
      if (token.isCurrent()) { setError("Data skuad tidak dapat dimuat."); setView(null) }
    } finally {
      if (token.isCurrent()) setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const change = (key: "role" | "depth" | "source", value: string, setter: (v: string) => void) => {
    setter(value)
    const params = new URLSearchParams(window.location.search)
    params.set(key, value)
    window.history.replaceState({}, "", `?${params.toString()}`)
    void load()
  }

  const selectPlayer = (id: string) => {
    setSelected(id)
    const params = new URLSearchParams(window.location.search)
    params.set("player", id)
    window.history.replaceState({}, "", `?${params.toString()}`)
  }

  const grid = (r: string, d: string) => view?.roleGroups.find((g) => g.role === r && g.depth === d)
  const selectedRow = view?.rows.find((p) => p.id === selected) ?? null

  return (
    <>
      <div className="ju-pagehead" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <div>
          <h2>Skuad & Kedalaman — READ ONLY</h2>
          <p>Hanya membaca pemain hasil commit. Tidak ada penulisan roster, gaji, atau konektor Academy.</p>
        </div>
        <span className="ju-badge">READ_ONLY</span>
      </div>

      {error && <div className="ju-error" role="alert">{error} <button className="ju-btn" onClick={() => void load()}>Coba lagi</button></div>}
      {loading && <div className="ju-card" role="status">Memuat skuad tersimpan...</div>}

      {view && (
        <>
          <div className="ju-card">
            {view.truncated && (
              <div className="ju-error" role="alert">
                Data hanya sebagian (dibatasi 2.000 baris). Jumlah, matriks, dan cakupan di bawah tidak boleh dianggap lengkap.
              </div>
            )}
            <p style={{ fontSize: 13, marginTop: 0 }}>
              {view.truncated ? "Pemain unik (sebagian)" : "Pemain unik"} <strong>{view.headcount}</strong> ·
              {" "}{view.truncated ? "slot cakupan (sebagian)" : "slot cakupan"} <strong>{view.coverageSlots}</strong>
              {" "}({ROLES.length} peran × {DEPTHS.length} level) · tanpa grup <strong>{view.ungrouped}</strong>
            </p>
            <p style={{ fontSize: 12, opacity: 0.8 }}>
              Data impor klub · {view.season.verified ? "Musim terhubung" : "Musim belum dikaitkan"} ·{" "}
              {view.targetSource === "SAVED_PLAYBOOK" ? "target mengikuti playbook tersimpan" : "target memakai asumsi default karena playbook tersimpan tidak tersedia"}.
              {" "}Pratinjau yang belum dikomit tidak ditampilkan.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
              <label>Role <select value={role} onChange={(e) => change("role", e.target.value, setRole)}>
                <option value="ALL">Semua</option>{ROLES.map((r) => <option key={r}>{r}</option>)}
              </select></label>
              <label>Depth <select value={depth} onChange={(e) => change("depth", e.target.value, setDepth)}>
                <option value="ALL">Semua</option>{DEPTHS.map((d) => <option key={d}>{d}</option>)}
              </select></label>
              <label>Sumber <select value={source} onChange={(e) => change("source", e.target.value, setSource)}>
                <option value="ALL">Semua</option>
                <option value="TEMPLATE_PRD">Template PRD</option>
                <option value="INPUT_MANUAL_KLUB">Input manual klub</option>
              </select></label>
            </div>
            <p style={{ fontSize: 12 }}>Filter dan pemain pilihan dipertahankan pada URL; tidak mengubah data.</p>
          </div>

          <div className="ju-card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Matriks cakupan</h3>
            <p style={{ fontSize: 12 }}>
              STARTER/BACKUP diurutkan berdasarkan ARI sebagai heuristik, bukan penilaian kecocokan final.
              U21_SHADOW hanya untuk pemain berusia di bawah 21 tahun pada tanggal hari ini; bukan aturan eligibilitas liga.
            </p>
            <div role="region" aria-label="Matriks cakupan peran dan level" tabIndex={0}
              onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
              style={{ overflowX: "auto", outline: focus ? "3px solid #2563eb" : "none" }}>
              <table className="ju-table" style={{ minWidth: 720 }}>
                <thead><tr><th>Peran</th>{DEPTHS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
                <tbody>
                  {ROLES.map((r) => (
                    <tr key={r}><td>{r}</td>{DEPTHS.map((d) => {
                      const cell = grid(r, d)
                      return <td key={d}>{cell?.playerName ?? "—"}</td>
                    })}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 12 }}>Kekurangan: {view.gaps.map((g) => `${g.role}/${g.depth}`).join(", ") || "tidak ada"}.</p>
          </div>

          <div className="ju-card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Matriks usia & kuota grade ({view.targetSource === "SAVED_PLAYBOOK" ? "dari target tersimpan" : "asumsi default"})</h3>
            <p style={{ fontSize: 13 }}>
              {view.ageMatrix.map((b) => `${b.bracket}: ${b.slots} (${b.percent}%)`).join(" · ")}
              {" | "}Grade A {view.gradeQuota.A?.join("–")} · B {view.gradeQuota.B?.join("–")} · C {view.gradeQuota.C?.join("–")}
            </p>
          </div>

          <div className="ju-card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Pemain tersimpan ({view.rows.length})</h3>
            <div role="region" aria-label="Daftar pemain tersimpan" tabIndex={0} style={{ overflowX: "auto" }}>
              <table className="ju-table" style={{ minWidth: 660 }}>
                <thead><tr><th>Nama</th><th>Peran</th><th>Depth</th><th>Tanggal lahir</th><th>Grade</th><th>ARI</th><th>Sumber/baris</th><th>Pilih</th></tr></thead>
                <tbody>
                  {view.rows.map((p) => (
                    <tr key={p.id} style={selected === p.id ? { outline: "2px solid #2563eb" } : undefined}>
                      <td>{p.full_name}</td><td>{p.role}</td><td>{p.depth ?? "—"}</td>
                      <td>{p.date_of_birth}</td><td>{p.current_ability_grade ?? "—"}</td>
                      <td>{p.academy_readiness_index ?? "—"}</td>
                      <td>{p.source_label ?? "—"} / {p.source_row ?? "—"}</td>
                      <td><button type="button" className="ju-btn" aria-pressed={selected === p.id}
                        onClick={() => selectPlayer(p.id)}>{selected === p.id ? "Dipilih" : "Lihat detail"}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {view.rows.length === 0 && <p style={{ fontSize: 13 }}>Tidak ada pemain yang cocok dengan filter.</p>}
          </div>

          {selectedRow && (
            <div className="ju-card" style={{ marginTop: 16 }} aria-live="polite">
              <h3 style={{ marginTop: 0 }}>Detail: {selectedRow.full_name}</h3>
              <p style={{ fontSize: 13 }}>{selectedRow.fit}</p>
              <p style={{ fontSize: 12 }}>
                Sumber {selectedRow.source_label ?? "—"} · baris {selectedRow.source_row ?? "—"} · diimpor{" "}
                {selectedRow.imported_at ? new Date(selectedRow.imported_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "—"}.
                {" "}Penjelasan ini hanya membaca field tersimpan; bukan rekomendasi taktis.
              </p>
            </div>
          )}
          <p style={{ fontSize: 12, marginTop: 12 }}><Link href="/juara/squad/import">Kembali ke pratinjau impor</Link></p>
        </>
      )}
    </>
  )
}
