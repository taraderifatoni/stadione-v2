"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { estimateUnitIdr } from "@/lib/merch/catalog"
import { subsidyFromPct } from "@/lib/merch/form-helpers"
import {
  sponsorFlowSteps,
  sponsorProposalSummary,
  stateLabel,
} from "@/lib/merch/status-labels"
import {
  api,
  postJson,
  fmtIdr,
  fmtDate,
  Alert,
  NoticeView,
  useNotice,
  useMe,
  NeedLogin,
  StateMessage,
  StatePill,
  StatusSteps,
  Pill,
  Stepper,
} from "../_ui"

const PLACEMENTS = ["Dada", "Punggung", "Depan", "Samping"]
const DEFAULT_BASE_ESTIMATE_IDR = 5_000_000

interface SponsorProfile {
  id: string
  org_name: string
  status: string
}

interface SponsorProposal {
  id: string
  placement: string
  subsidy_idr: number
  team_id?: string | null
  order_id?: string | null
  status: string
  note?: string | null
  created_at?: string
}

interface SponsorOrder {
  id: string
  state: string
}

interface SponsorTeam {
  id: string
  name?: string
  product?: string
  target_qty?: number
  locked?: boolean
}

interface SponsorPart {
  id: string
  order_id: string
  payer_label?: string | null
  amount_idr: number
  status: string
}

interface SponsorPayload {
  sponsors: SponsorProfile[]
  proposals: SponsorProposal[]
  orders: SponsorOrder[]
  teams: SponsorTeam[]
  parts: SponsorPart[]
}

export default function SponsorPage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<SponsorPayload>({ sponsors: [], proposals: [], orders: [], teams: [], parts: [] })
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
  const [linkTeamPick, setLinkTeamPick] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const r = await api("/api/merch/sponsor")
    if (r.ok) {
      setData(r.data)
      if (!sponsorId && r.data.sponsors?.[0]?.id) setSponsorId(r.data.sponsors[0].id)
    } else if (r.status !== 401) setError(r.data?.error || "Gagal memuat halaman sponsor")
    setLoading(false)
  }, [sponsorId])
  useEffect(() => { if (!meLoading) load() }, [meLoading, load])

  async function act(body: Record<string, unknown>, okText: string, key = String(body.action || "act")) {
    setBusy(key); setError("")
    try {
      const r = await postJson("/api/merch/sponsor", body)
      if (!r.ok) { setError(r.data?.error || "Perubahan sponsor belum berhasil"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function createSponsor(e: React.FormEvent) {
    e.preventDefault()
    const r = await act(
      { action: "sponsor_create", org_name: orgName.trim() },
      "Profil sponsor berhasil didaftarkan! Menunggu persetujuan tim Stadione.",
      "screate",
    )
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
      action: "proposal_create",
      sponsorId,
      placement,
      subsidy_idr: amount,
      ...(teamId ? { teamId } : {}),
      note: note.trim(),
    }, "Proposal subsidi berhasil dikirim! Tim Stadione akan segera meninjaunya.", "pcreate")
    if (r) { setNote("") }
  }

  async function payPart(part: SponsorPart) {
    setPaying(part.id); setError("")
    try {
      const r = await postJson("/api/merch/checkout", { orderId: part.order_id, partId: part.id })
      if (!r.ok) { setError(r.data?.error || "Pembayaran belum bisa dimulai. Coba lagi sebentar."); return }
      if (r.data.url) {
        show("ok", "Tautan pembayaran siap. Mengarahkan…")
        try { window.location.assign(r.data.url) } catch { /* ignore */ }
      } else {
        show("ok", "Bagian sponsor sudah lunas.")
        await load()
      }
    } finally { setPaying("") }
  }

  function focusProposalForm() {
    document.getElementById("form-proposal")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  if (meLoading || loading) return <div className="m-wrap"><div className="m-empty">Memuat halaman sponsor…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk ke halaman sponsor" /></div>

  const sponsors = data.sponsors || []
  const sponsor = sponsors.find(s => s.id === sponsorId) || sponsors[0] || null
  const proposals = data.proposals || []
  const orders = data.orders || []
  const teams = data.teams || []
  const parts = data.parts || []
  const selectedTeam = teams.find(t => t.id === teamId) || null
  const baseEstimateIdr = selectedTeam && selectedTeam.product
    ? estimateUnitIdr({ product: selectedTeam.product, qty: Math.max(1, Number(selectedTeam.target_qty || 12)) }) * Math.max(1, Number(selectedTeam.target_qty || 12))
    : DEFAULT_BASE_ESTIMATE_IDR
  const computedSubsidyIdr = subsidyFromPct(baseEstimateIdr, subsidyPct)

  const flowSteps = sponsorFlowSteps({
    hasProfile: sponsors.length > 0,
    profileStatus: sponsor?.status,
    hasProposal: proposals.length > 0,
    hasApprovedProposal: proposals.some(p => p.status === "approved"),
    hasLinkedOrder: proposals.some(p => Boolean(p.order_id)),
  })

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 14 }}>
        <div>
          <div className="m-kicker">Sponsor tim</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>Dukung tim &amp; pasang logo brandmu</h1>
          <p className="m-small m-muted" style={{ margin: 0 }}>
            Bantu biaya jersey komunitas sambil tampilkan logo brandmu. Bagian subsidi dibayar terpisah dan khusus untuk tim yang didukung.
          </p>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/my" className="m-btn">Tim &amp; pesanan</Link>
          <Link href="/merch/team/new" className="m-btn">Buat tim</Link>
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

      <div className="m-card m-stack" style={{ marginBottom: 18 }}>
        <div className="m-panel-title" style={{ marginBottom: 0 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Alur kerja sama sponsor (3 langkah)</h2>
          <span className="m-small m-muted">Ikuti langkah berurutan sampai subsidimu terpasang di pesanan tim</span>
        </div>
        <StatusSteps steps={flowSteps} />
      </div>

      {sponsors.length === 0 ? (
        <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
          <form className="m-card m-stack" onSubmit={createSponsor}>
            <h2 className="m-h3" style={{ margin: 0 }}>Daftarkan profil sponsor</h2>
            <p className="m-small m-muted" style={{ margin: 0 }}>
              Mulai dengan mendaftarkan nama brand, usaha, atau komunitasmu. Setelah disetujui, kamu bisa langsung mengirim proposal subsidi untuk tim.
            </p>
            <div className="m-field">
              <label htmlFor="org-name">Nama brand / organisasi</label>
              <input id="org-name" className="m-input" required minLength={2} maxLength={120} value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Contoh: Kopi Lapangan Nusantara" />
            </div>
            <div>
              <button type="submit" className="m-btn m-btn-primary" disabled={busy === "screate"}>
                {busy === "screate" ? "Mendaftarkan…" : "Daftar jadi sponsor"}
              </button>
            </div>
          </form>
          <div className="m-empty m-stack" style={{ alignItems: "center", padding: "28px 18px" }}>
            <div className="m-h3" style={{ margin: 0 }}>Belum ada proposal sponsor</div>
            <p className="m-small m-muted" style={{ margin: 0, maxWidth: "42ch" }}>
              Setelah profil sponsormu terdaftar dan disetujui tim Stadione, proposal subsidi dan tagihan sponsor akan tampil rapi di sini.
            </p>
          </div>
        </div>
      ) : (
        <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
          <div className="m-stack">
            <div className="m-card m-stack">
              <div className="m-panel-title" style={{ marginBottom: 0 }}>
                <div>
                  <h2 className="m-h3" style={{ margin: 0 }}>{sponsor.org_name}</h2>
                  <span className="m-small m-muted">Profil sponsor terdaftar</span>
                </div>
                <StatePill state={sponsor.status} />
              </div>
              {sponsors.length > 1 && (
                <select className="m-select" value={sponsorId} onChange={e => setSponsorId(e.target.value)} aria-label="Pilih sponsor">
                  {sponsors.map(s => (
                    <option key={s.id} value={s.id}>{s.org_name} ({stateLabel(s.status)})</option>
                  ))}
                </select>
              )}
              {sponsor.status !== "approved" ? (
                <Alert kind="info">
                  {sponsor.status === "rejected"
                    ? "Profil sponsor belum disetujui. Hubungi tim Stadione untuk peninjauan ulang."
                    : "Profil sponsormu sedang ditinjau tim Stadione. Begitu disetujui, tombol kirim proposal di bawah langsung aktif."}
                </Alert>
              ) : (
                <Alert kind="ok">Profil sponsormu sudah aktif! Kamu bisa mengirim proposal subsidi kapan saja.</Alert>
              )}
            </div>

            <form id="form-proposal" className="m-card m-stack" onSubmit={createProposal}>
              <h2 className="m-h3" style={{ margin: 0 }}>Ajukan proposal subsidi</h2>
              <div>
                <div className="m-label" style={{ marginBottom: 6 }}>Posisi logo di jersey</div>
                <div className="m-choice-grid">
                  {PLACEMENTS.map(p => (
                    <button key={p} type="button" className="m-choice" data-active={placement === p} aria-pressed={placement === p} onClick={() => setPlacement(p)}>{p}</button>
                  ))}
                </div>
              </div>
              <div className="m-field">
                <label htmlFor="team-pick">Tim tujuan (opsional)</label>
                <select id="team-pick" className="m-select" value={teamId} onChange={e => setTeamId(e.target.value)}>
                  <option value="">— Semua tim (proposal umum) —</option>
                  {teams.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {t.product} · {t.target_qty} pcs · {t.locked ? "terkunci" : "terbuka"}
                    </option>
                  ))}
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
                    ? `Perkiraan pesanan ${selectedTeam.name} (${selectedTeam.target_qty} pcs ${selectedTeam.product}): ${fmtIdr(baseEstimateIdr)}. Subsidi diajukan: ${fmtIdr(computedSubsidyIdr)}.`
                    : `Acuan paket tim standar: ${fmtIdr(baseEstimateIdr)}. Subsidi diajukan: ${fmtIdr(computedSubsidyIdr)} (batas Rp 50.000 – Rp 50.000.000).`}
                </span>
              </div>
              <div className="m-field">
                <label htmlFor="prop-note">Catatan untuk tim &amp; peninjau (opsional)</label>
                <input id="prop-note" className="m-input" maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="Misal: logo dikirim warna putih untuk jersey gelap" />
              </div>
              <div>
                <button type="submit" className="m-btn m-btn-primary" disabled={busy === "pcreate" || sponsor.status !== "approved"}>
                  {busy === "pcreate" ? "Mengirim proposal…" : "Kirim proposal subsidi"}
                </button>
              </div>
            </form>
          </div>

          <div className="m-stack">
            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Proposal saya ({proposals.length})</h2>
              {proposals.length === 0 ? (
                <div className="m-empty m-stack" style={{ alignItems: "center", padding: "22px 16px" }}>
                  <div className="m-h3" style={{ margin: 0 }}>Belum ada proposal subsidi</div>
                  <p className="m-small m-muted" style={{ margin: 0, maxWidth: "40ch" }}>
                    Pilih posisi logo dan besar subsidi di formulir sebelah untuk mulai mendukung tim pilihanmu.
                  </p>
                  <div className="m-btn-row">
                    <button type="button" className="m-btn m-btn-primary m-btn-sm" onClick={focusProposalForm}>
                      Buat proposal pertama
                    </button>
                    <Link href="/merch/team/new" className="m-btn m-btn-sm">Buat tim baru</Link>
                  </div>
                </div>
              ) : proposals.map(p => {
                const tm = teams.find(t => t.id === p.team_id) || null
                const summary = sponsorProposalSummary({
                  status: p.status,
                  hasTeam: Boolean(tm || p.team_id),
                  hasAvailableTeams: teams.length > 0,
                  hasOrder: Boolean(p.order_id),
                  teamName: tm?.name || null,
                  note: p.note,
                })
                const chosenLinkTeam = p.team_id || linkTeamPick[p.id] || teams[0]?.id || ""
                return (
                  <div key={p.id} className="m-card m-card-soft m-stack" style={{ padding: 14 }}>
                    <div className="m-row-between">
                      <div>
                        <strong>Logo {p.placement} · Subsidi {fmtIdr(p.subsidy_idr)}</strong>
                        <div className="m-small m-muted">
                          {tm ? `Tim ${tm.name}` : "Proposal umum"}
                          {p.note ? ` · ${p.note}` : ""} · {fmtDate(p.created_at)}
                        </div>
                      </div>
                      <Pill tone={summary.tone}>{summary.headline}</Pill>
                    </div>

                    <StatusSteps steps={summary.steps} compact />

                    <div className="m-next-banner" data-tone={summary.tone}>
                      <span className="m-small">{summary.description}</span>
                    </div>

                    <div className="m-btn-row">
                      {summary.canLinkTeam && chosenLinkTeam && (
                        <>
                          {!p.team_id && teams.length > 1 && (
                            <select
                              className="m-select"
                              style={{ width: "auto", minWidth: 160 }}
                              aria-label="Pilih tim untuk ditautkan"
                              value={chosenLinkTeam}
                              onChange={e => setLinkTeamPick(prev => ({ ...prev, [p.id]: e.target.value }))}
                            >
                              {teams.map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                              ))}
                            </select>
                          )}
                          <Link href={`/merch/team/${chosenLinkTeam}`} className="m-btn m-btn-primary m-btn-sm">
                            Tautkan ke tim
                          </Link>
                        </>
                      )}
                      {p.order_id && (
                        <Link href={`/merch/orders/${p.order_id}`} className="m-btn m-btn-primary m-btn-sm">
                          Lihat pesanan tim
                        </Link>
                      )}
                      {p.status === "submitted" && sponsor && (
                        <button
                          type="button"
                          className="m-btn m-btn-sm m-btn-danger"
                          disabled={busy === "wd:" + p.id}
                          onClick={() => act(
                            { action: "proposal_withdraw", sponsorId: sponsor.id, proposalId: p.id },
                            "Proposal berhasil ditarik.",
                            "wd:" + p.id,
                          )}
                        >
                          {busy === "wd:" + p.id ? "Menarik…" : "Tarik proposal"}
                        </button>
                      )}
                      {p.status === "rejected" && (
                        <button type="button" className="m-btn m-btn-sm" onClick={focusProposalForm}>
                          Ajukan proposal baru
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Tagihan bagian sponsor</h2>
              {parts.length === 0 ? (
                <div className="m-empty m-stack" style={{ alignItems: "center", padding: "22px 16px" }}>
                  <div className="m-h3" style={{ margin: 0 }}>Belum ada tagihan sponsor</div>
                  <p className="m-small m-muted" style={{ margin: 0, maxWidth: "42ch" }}>
                    Tagihan bagian sponsormu akan muncul otomatis di sini setelah proposal disetujui dan dipakai di pesanan tim.
                  </p>
                  <Link href="/merch/my" className="m-btn m-btn-sm">Lihat tim &amp; pesanan</Link>
                </div>
              ) : parts.map(p => {
                const o = orders.find(x => x.id === p.order_id)
                return (
                  <div key={p.id} className="m-card m-card-soft m-row-between" style={{ padding: 12 }}>
                    <div>
                      <strong className="m-small">{p.payer_label || "Bagian sponsor"}</strong>
                      <div className="m-small m-muted">
                        {fmtIdr(p.amount_idr)} · Pesanan #{String(p.order_id).slice(0, 8)} {o ? `· ${stateLabel(o.state)}` : ""}
                      </div>
                    </div>
                    <div className="m-row" style={{ gap: 6 }}>
                      <StatePill state={p.status} />
                      {p.status === "pending" && (
                        <button
                          type="button"
                          className="m-btn m-btn-sm m-btn-primary"
                          disabled={paying === p.id || o?.state === "expired"}
                          onClick={() => payPart(p)}
                        >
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
