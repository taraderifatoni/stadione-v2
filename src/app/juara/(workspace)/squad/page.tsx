"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { createRevisionGuard } from "@/lib/juara/w05/request-revision"
import { createSquadController, type SquadEnvelope, type SquadState } from "@/lib/juara/w06/response"
import { juaraLabel } from "@/lib/juara/labels"

type View = SquadEnvelope

const ROLES = ["GK", "RCB", "LCB", "RB", "LB", "CDM", "RCM", "LCM", "RW", "LW", "ST"]
const DEPTHS = ["STARTER", "BACKUP", "U21_SHADOW"]

export default function SquadPage() {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState("ALL")
  const [depth, setDepth] = useState("ALL")
  const [source, setSource] = useState("ALL")
  const [selected, setSelected] = useState("")
  const guardRef = useRef(createRevisionGuard())
  const controllerRef = useRef<ReturnType<typeof createSquadController> | null>(null)

  const applyState = useCallback((p: Partial<SquadState>) => {
    if (p.view !== undefined) setView(p.view)
    if (p.error !== undefined) setError(p.error)
    if (p.loading !== undefined) setLoading(p.loading)
    if (p.role !== undefined) setRole(p.role)
    if (p.depth !== undefined) setDepth(p.depth)
    if (p.source !== undefined) setSource(p.source)
    if (p.selected !== undefined) setSelected(p.selected)
  }, [])

  const load = useCallback(async () => {
    if (controllerRef.current == null) {
      controllerRef.current = createSquadController({
        guard: guardRef.current,
        apply: applyState,
        fetchImpl: (input, init) => fetch(input, init),
      })
    }
    await controllerRef.current.load(window.location.search)
  }, [applyState])

  useEffect(() => {
    void load()
  }, [load])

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
      <div className="ju-pagehead">
        <div>
          <h2>Skuad &amp; Kedalaman</h2>
          <p>Ringkasan susunan pemain, cakupan setiap posisi, dan kesiapan skuad klub Anda.</p>
        </div>
        <Link className="ju-btn ju-btn-primary" href="/juara/squad/import">
          Impor daftar pemain
        </Link>
      </div>

      {error && (
        <div className="ju-error" role="alert" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
          <span>{error}</span>
          <button type="button" className="ju-btn" onClick={() => void load()}>
            Coba lagi
          </button>
        </div>
      )}
      {loading && (
        <div className="ju-card" role="status">
          Memuat data skuad klub...
        </div>
      )}

      {view && (
        <>
          <div className="ju-card">
            {view.truncated && (
              <div className="ju-error" role="alert" style={{ marginBottom: 12 }}>
                Menampilkan sebagian data (hingga 2.000 pemain). Gunakan filter untuk melihat posisi tertentu.
              </div>
            )}
            <p style={{ fontSize: 15, marginTop: 0 }}>
              Total pemain <strong>{view.headcount}</strong> · Slot terisi{" "}
              <strong>{view.coverageSlots}</strong> ({ROLES.length} posisi × {DEPTHS.length} lapis) · Belum dikelompokkan{" "}
              <strong>{view.ungrouped}</strong>
            </p>
            <p className="ju-inline-note" style={{ margin: 0 }}>
              {view.season.verified ? "Terhubung dengan musim aktif klub" : "Musim klub belum dipilih"} ·{" "}
              {view.targetSource === "SAVED_PLAYBOOK"
                ? "Mengikuti target playbook tersimpan"
                : "Menggunakan acuan standar klub"}
            </p>

            <div className="ju-filter-bar">
              <label className="ju-field">
                Posisi
                <select className="ju-input" value={role} onChange={(e) => change("role", e.target.value, setRole)}>
                  <option value="ALL">Semua posisi</option>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ju-field">
                Kedalaman
                <select className="ju-input" value={depth} onChange={(e) => change("depth", e.target.value, setDepth)}>
                  <option value="ALL">Semua lapis</option>
                  {DEPTHS.map((d) => (
                    <option key={d} value={d}>
                      {juaraLabel(d)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ju-field">
                Sumber data
                <select className="ju-input" value={source} onChange={(e) => change("source", e.target.value, setSource)}>
                  <option value="ALL">Semua sumber</option>
                  <option value="TEMPLATE_PRD">{juaraLabel("TEMPLATE_PRD")}</option>
                  <option value="INPUT_MANUAL_KLUB">{juaraLabel("INPUT_MANUAL_KLUB")}</option>
                </select>
              </label>
            </div>
          </div>

          <div className="ju-card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Matriks cakupan posisi</h3>
            <p className="ju-inline-note" style={{ marginTop: 0 }}>
              Pemetaan pemain inti, pelapis, dan talenta U-21 untuk setiap posisi di lapangan.
            </p>
            <div role="region" aria-label="Matriks cakupan posisi dan kedalaman" tabIndex={0} style={{ overflowX: "auto" }}>
              <table className="ju-table" style={{ minWidth: 640 }}>
                <thead>
                  <tr>
                    <th>Posisi</th>
                    {DEPTHS.map((d) => (
                      <th key={d}>{juaraLabel(d)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROLES.map((r) => (
                    <tr key={r}>
                      <td><strong>{r}</strong></td>
                      {DEPTHS.map((d) => {
                        const cell = grid(r, d)
                        return <td key={d}>{cell?.playerName ?? "—"}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ju-inline-note" style={{ marginTop: 12, marginBottom: 0 }}>
              Slot yang masih kosong:{" "}
              {view.gaps.map((g) => `${g.role} (${juaraLabel(g.depth)})`).join(", ") || "semua terisi"}.
            </p>
          </div>

          <div className="ju-card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>
              Sebaran usia &amp; kuota grade ({view.targetSource === "SAVED_PLAYBOOK" ? "sesuai playbook" : "acuan standar"})
            </h3>
            <p style={{ fontSize: 14, margin: 0 }}>
              {view.ageMatrix.map((b) => `${b.bracket}: ${b.slots} (${b.percent}%)`).join(" · ")}
              {" | "}Grade A {view.gradeQuota.A?.join("–")} · B {view.gradeQuota.B?.join("–")} · C{" "}
              {view.gradeQuota.C?.join("–")}
            </p>
          </div>

          <div className="ju-card" style={{ marginTop: 16 }}>
            <h3 style={{ marginTop: 0 }}>Daftar pemain ({view.rows.length})</h3>
            <div role="region" aria-label="Daftar pemain tersimpan" tabIndex={0} style={{ overflowX: "auto" }}>
              <table className="ju-table" style={{ minWidth: 660 }}>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Posisi</th>
                    <th>Kedalaman</th>
                    <th>Tanggal lahir</th>
                    <th>Grade</th>
                    <th>Kesiapan</th>
                    <th>Sumber</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((p) => (
                    <tr key={p.id} data-selected={selected === p.id}>
                      <td><strong>{p.full_name}</strong></td>
                      <td>{p.role}</td>
                      <td>{juaraLabel(p.depth)}</td>
                      <td>{p.date_of_birth}</td>
                      <td>{p.current_ability_grade ?? "—"}</td>
                      <td>{p.academy_readiness_index ?? "—"}</td>
                      <td>{juaraLabel(p.source_label)}</td>
                      <td>
                        <button
                          type="button"
                          className="ju-btn"
                          aria-pressed={selected === p.id}
                          onClick={() => selectPlayer(p.id)}
                        >
                          {selected === p.id ? "Dipilih" : "Detail"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {view.rows.length === 0 && (
              <p className="ju-inline-note" style={{ marginTop: 12 }}>
                Tidak ada pemain yang sesuai dengan filter pilihan Anda.
              </p>
            )}
          </div>

          {selectedRow && (
            <div className="ju-card" style={{ marginTop: 16 }} aria-live="polite">
              <h3 style={{ marginTop: 0 }}>Profil singkat: {selectedRow.full_name}</h3>
              <p style={{ fontSize: 14 }}>{selectedRow.fit}</p>
              <p className="ju-inline-note" style={{ margin: 0 }}>
                Sumber: {juaraLabel(selectedRow.source_label)} · Diperbarui{" "}
                {selectedRow.imported_at
                  ? new Date(selectedRow.imported_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })
                  : "—"}
              </p>
            </div>
          )}
        </>
      )}
    </>
  )
}
