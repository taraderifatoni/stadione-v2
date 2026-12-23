"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { estimateUnitIdr } from "@/lib/merch/catalog"
import { subsidyFromPct } from "@/lib/merch/form-helpers"
import {
  api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StateMessage, StatePill, Stepper,
} from "../_ui"

const PLACEMENTS = ["Dada", "Punggung", "Depan", "Samping"]
const DEFAULT_BASE_ESTIMATE_IDR = 5_000_000

export default function SponsorPage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<any>({ sponsors: [], proposals: [], orders: [], teams: [], parts: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")

  const [orgName, setOrgName] = useState("")
  const [sponsorId, setSponsorId] = useState("")
  const [placement, setPlacement] = useState("Dada")
  const [subsidyPct, setSubsidyPct] = useState(25)
  const [teamId, setTeamId] = useState("")
  const [note, setNote] = useState("")
  const [paying, setPaying] = useState("")

  const load = useCallback(async () => {
    const r = await api("/api/merch/sponsor")
    if (r.ok) {
      setData(r.data)
      if (!sponsorId && r.data.sponsors?.[0]?.id) setSponsorId(r.data.sponsors[0].id)
    } else if (r.status !== 401) setError(r.data?.error || "Gagal memuat portal sponsor")
    setLoading(false)
  }, [sponsorId])
  useEffect(() => { if (!meLoading) load() }, [meLoading, load])

  async function act(body: Record<string, unknown>, okText: string, key = String(body.action || "act")) {
    setBusy(key); setError("")
    try {
      const r = await postJson("/api/merch/sponsor", body)
      if (!r.ok) { setError(r.data?.error || "Aksi sponsor gagal"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function createSponsor(e: React.FormEvent) {
    e.preventDefault()
    const r = await act({ action: "sponsor_create", org_name: orgName.trim() }, "Profil sponsor dibuat. Menunggu persetujuan admin.", "screate")
    if (r) { setOrgName(""); setSponsorId(r.sponsor.id) }
  }

  async function createProposal(e: React.FormEvent) {
    e.preventDefault()
    if (!sponsorId) { setError("Pilih profil sponsor terlebih dahulu."); return }
    const teamsList = (data.teams || []) as Array<{ id: string; name?: string; product?: string; target_qty?: number; locked?: boolean }>
    const chosenTeam = teamsList.find(t => t.id === teamId) || null
    const baseEst = chosenTeam && chosenTeam.product
      ? estimateUnitIdr({ product: chosenTeam.product, qty: Math.max(1, Number(chosenTeam.target_qty || 12)) }) * Math.max(1, Number(chosenTeam.target_qty || 12))
      : DEFAULT_BASE_ESTIMATE_IDR
    const amount = subsidyFromPct(baseEst, subsidyPct)
    const r = await act({
      action: "proposal_create", sponsorId, placement, subsidy_idr: amount,
      ...(teamId ? { teamId } : {}), note: note.trim(),
    }, "Proposal subsidi dikirim ke admin.", "pcreate")
    if (r) { setNote("") }
  }

  async function payPart(part: any) {
    setPaying(part.id); setError("")
    try {
      const r = await postJson("/api/merch/checkout", { orderId: part.order_id, partId: part.id })
      if (!r.ok) { setError(r.data?.error || "Pembayaran belum bisa dimulai. Coba lagi sebentar."); return }
      if (r.data.url) {
        show("ok", "Link pembayaran siap. Mengarahkan…")
        try { window.location.assign(r.data.url) } catch { /* ignore */ }
      } else {
        show("ok", "Porsi sponsor sudah lunas.")
        await load()
      }
    } finally { setPaying("") }
  }

  if (meLoading || loading) return <div className="m-wrap"><div className="m-empty">Memuat portal sponsor…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk ke portal sponsor" /></div>

  const sponsors = data.sponsors || []
  const sponsor = sponsors.find((s: any) => s.id === sponsorId) || sponsors[0] || null
  const proposals = data.proposals || []
  const orders = data.orders || []
  const teams = (data.teams || []) as Array<{ id: string; name?: string; product?: string; target_qty?: number; locked?: boolean }>
  const parts = data.parts || []
  const selectedTeam = teams.find(t => t.id === teamId) || null
  const baseEstimateIdr = selectedTeam && selectedTeam.product
    ? estimateUnitIdr({ product: selectedTeam.product, qty: Math.max(1, Number(selectedTeam.target_qty || 12)) }) * Math.max(1, Number(selectedTeam.target_qty || 12))
    : DEFAULT_BASE_ESTIMATE_IDR
  const computedSubsidyIdr = subsidyFromPct(baseEstimateIdr, subsidyPct)

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 14 }}>
        <div>
          <div className="m-kicker">Portal sponsor</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>Subsidi tim &amp; pembayaran porsi</h1>
          <p className="m-small m-muted" style={{ margin: 0 }}>Sponsor terverifikasi mengajukan penempatan logo &amp; subsidi; admin menyetujui. Bagian subsidi dibayar terpisah dan tidak boleh dipakai untuk pesanan sendiri.</p>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/my" className="m-btn">Akun saya</Link>
          <Link href="/merch/team/new" className="m-btn">Lihat tim</Link>
        </div>
      </div>
      <NoticeView notice={notice} />
      {error && (
        <div style={{ marginBottom: 12 }}>
          <StateMessage
            kind="error"
            message={error}
            actionHref="/merch/my"
            actionLabel="Kembali ke akun"
          />
        </div>
      )}

      {sponsors.length === 0 ? (
        <form className="m-card m-stack" onSubmit={createSponsor} style={{ maxWidth: 560 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Daftarkan profil sponsor</h2>
          <div className="m-field">
            <label htmlFor="org-name">Nama organisasi / brand</label>
            <input id="org-name" className="m-input" required minLength={2} maxLength={120} value={orgName} onChange={e => setOrgName(e.target.value)} />
          </div>
          <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "screate"}>{busy === "screate" ? "Mendaftarkan…" : "Daftar sponsor"}</button></div>
        </form>
      ) : (
        <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
          <div className="m-stack">
            <div className="m-card m-stack">
              <div className="m-panel-title" style={{ marginBottom: 0 }}>
                <div>
                  <h2 className="m-h3" style={{ margin: 0 }}>{sponsor.org_name}</h2>
                  <span className="m-small m-muted">Profil sponsor</span>
                </div>
                <StatePill state={sponsor.status} />
              </div>
              {sponsors.length > 1 && (
                <select className="m-select" value={sponsorId} onChange={e => setSponsorId(e.target.value)} aria-label="Pilih sponsor">
                  {sponsors.map((s: any) => <option key={s.id} value={s.id}>{s.org_name} ({s.status})</option>)}
                </select>
              )}
              {sponsor.status !== "approved" && (
                <Alert kind="info">Proposal subsidi dapat dibuat setelah admin menyetujui profil sponsor.</Alert>
              )}
            </div>

            <form className="m-card m-stack" onSubmit={createProposal}>
              <h2 className="m-h3" style={{ margin: 0 }}>Ajukan proposal subsidi</h2>
              <div>
                <div className="m-label" style={{ marginBottom: 6 }}>Penempatan logo</div>
                <div className="m-choice-grid">
                  {PLACEMENTS.map(p => (
                    <button key={p} type="button" className="m-choice" data-active={placement === p} onClick={() => setPlacement(p)}>{p}</button>
                  ))}
                </div>
              </div>
              <div className="m-field">
                <label htmlFor="team-pick">Tim tujuan (opsional)</label>
                <select id="team-pick" className="m-select" value={teamId} onChange={e => setTeamId(e.target.value)}>
                  <option value="">— Semua tim (proposal umum) —</option>
                  {teams.map(t => <option key={t.id} value={t.id}>{t.name} · {t.product} · {t.target_qty} pcs · {t.locked ? "terkunci" : "terbuka"}</option>)}
                </select>
              </div>
              <div className="m-field">
                <div className="m-label">Persentase subsidi</div>
                <Stepper
                  id="subsidy"
                  value={subsidyPct}
                  onChange={setSubsidyPct}
                  min={5}
                  max={100}
                  step={5}
                  format={n => `${n}% · ${fmtIdr(subsidyFromPct(baseEstimateIdr, n))}`}
                  ariaLabel="Persentase subsidi"
                  chips={[10, 25, 50, 100].map(pct => ({
                    value: pct,
                    label: `${pct}%`,
                    hint: fmtIdr(subsidyFromPct(baseEstimateIdr, pct)),
                  }))}
                />
                <span className="m-small m-muted">
                  {selectedTeam
                    ? `Estimasi pesanan ${selectedTeam.name} (${selectedTeam.target_qty} pcs ${selectedTeam.product}): ${fmtIdr(baseEstimateIdr)}. Subsidi diajukan: ${fmtIdr(computedSubsidyIdr)}.`
                    : `Acuan paket tim standar: ${fmtIdr(baseEstimateIdr)}. Subsidi diajukan: ${fmtIdr(computedSubsidyIdr)} (batas Rp 50.000 – Rp 50.000.000).`}
                </span>
              </div>
              <div className="m-field">
                <label htmlFor="prop-note">Catatan</label>
                <input id="prop-note" className="m-input" maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
              </div>
              <div>
                <button type="submit" className="m-btn m-btn-primary" disabled={busy === "pcreate" || sponsor.status !== "approved"}>
                  {busy === "pcreate" ? "Mengirim…" : "Kirim proposal"}
                </button>
              </div>
            </form>
          </div>

          <div className="m-stack">
            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Proposal saya ({proposals.length})</h2>
              {proposals.length === 0 ? (
                <StateMessage
                  message="Belum ada proposal subsidi. Kirim proposal lewat formulir di sebelah untuk mendukung tim."
                  actionHref="/merch/team/new"
                  actionLabel="Lihat halaman tim"
                />
              ) : proposals.map((p: any) => {
                const tm = teams.find((t: any) => t.id === p.team_id)
                return (
                  <div key={p.id} className="m-card m-card-soft m-row-between" style={{ padding: 10 }}>
                    <div>
                      <strong className="m-small">{p.placement} · {fmtIdr(p.subsidy_idr)}</strong>
                      <div className="m-small m-muted">{tm ? `Tim ${tm.name}` : "Umum"} {p.note ? `· ${p.note}` : ""} · {fmtDate(p.created_at)}</div>
                    </div>
                    <div className="m-row" style={{ gap: 6 }}>
                      <StatePill state={p.status} />
                      {p.status === "submitted" && sponsor && (
                        <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === "wd:" + p.id}
                          onClick={() => act({ action: "proposal_withdraw", sponsorId: sponsor.id, proposalId: p.id }, "Proposal ditarik.", "wd:" + p.id)}>
                          Tarik
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Pembayaran sponsor</h2>
              {parts.length === 0 ? (
                <StateMessage
                  message="Belum ada tagihan sponsor yang ditautkan ke akun ini. Tagihan akan muncul setelah tim memakai subsidimu."
                  actionHref="/merch/my"
                  actionLabel="Kembali ke akun"
                />
              ) : parts.map((p: any) => {
                const o = orders.find((x: any) => x.id === p.order_id)
                return (
                  <div key={p.id} className="m-card m-card-soft m-row-between" style={{ padding: 10 }}>
                    <div>
                      <strong className="m-small">{p.payer_label || "Porsi sponsor"}</strong>
                      <div className="m-small m-muted">{fmtIdr(p.amount_idr)} · Pesanan #{String(p.order_id).slice(0, 8)} {o ? `· ${o.state}` : ""}</div>
                    </div>
                    <div className="m-row" style={{ gap: 6 }}>
                      <StatePill state={p.status} />
                      {p.status === "pending" && (
                        <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={paying === p.id || o?.state === "expired"}
                          onClick={() => payPart(p)}>
                          {paying === p.id ? "Menyiapkan…" : "Bayar sekarang"}
                        </button>
                      )}
                      <Link href={`/merch/orders/${p.order_id}`} className="m-btn m-btn-sm">Detail</Link>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
