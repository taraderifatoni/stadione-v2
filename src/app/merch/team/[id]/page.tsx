"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { SIZES, ZONES, estimateUnitIdr } from "@/lib/merch/catalog"
import {
  api, patchJson, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, NeedLogin, StateMessage, StatePill, KitPreview, Stepper, paletteOf,
} from "../../_ui"

export default function TeamDetailPage() {
  const params = useParams<{ id: string }>()
  const raw = params?.id
  const id = Array.isArray(raw) ? raw[0] : String(raw || "")
  const { notice, show } = useNotice()

  const [team, setTeam] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [proposals, setProposals] = useState<any[]>([])
  const [designs, setDesigns] = useState<any[]>([])
  const [ordersClosed, setOrdersClosed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [needLogin, setNeedLogin] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")

  const [editName, setEditName] = useState("")
  const [editPayer, setEditPayer] = useState("Ketua")
  const [editTarget, setEditTarget] = useState(12)
  const [editDesign, setEditDesign] = useState("")

  const [inviteLink, setInviteLink] = useState("")
  const [copied, setCopied] = useState(false)

  const [mName, setMName] = useState("")
  const [mNumber, setMNumber] = useState("")
  const [mSize, setMSize] = useState("L")
  const [mQty, setMQty] = useState(1)

  const [zone, setZone] = useState("DIY")
  const [slotId, setSlotId] = useState("")
  const [sponsorProposalId, setSponsorProposalId] = useState("")
  const [opts, setOpts] = useState<any>({ options: [], shipping: null, rfq: false })
  const [quote, setQuote] = useState<any>(null)
  const [quoteError, setQuoteError] = useState("")

  const load = useCallback(async () => {
    const r = await api(`/api/merch/team/${id}`)
    if (!r.ok) {
      if (r.status === 401) setNeedLogin(true)
      else setError(r.data?.error || "Tim tidak ditemukan")
      setLoading(false)
      return
    }
    const t = r.data.team
    setOrdersClosed(!!r.data.orders_closed)
    setTeam(t); setMembers(r.data.members || []); setOrders(r.data.orders || []); setProposals(r.data.proposals || [])
    setEditName(t.name); setEditPayer(t.payer_mode); setEditTarget(Number(t.target_qty)); setEditDesign(t.design_id || "")
    setNeedLogin(false); setLoading(false)
  }, [id])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!team) return
    api("/api/merch/designs").then(r => { if (r.ok) setDesigns(r.data.designs || []) })
  }, [team?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const totalQty = useMemo(() => members.reduce((s, m) => s + Number(m.qty || 0), 0), [members])
  const nameNumber = team ? !["Topi", "Tote bag"].includes(team.product) : true

  useEffect(() => {
    if (!team) return
    const handle = window.setTimeout(async () => {
      if (!totalQty) { setOpts({ options: [], shipping: null, rfq: false }); setSlotId(""); return }
      const r = await api(`/api/merch/options?product=${encodeURIComponent(team.product)}&qty=${totalQty}&zone=${encodeURIComponent(zone)}`)
      if (r.ok) {
        const options = r.data.options || []
        setOpts({ options, shipping: r.data.shipping, rfq: r.data.rfq })
        const current = options.find((o: any) => o.slot_id === slotId && !o.unavailable_reason)
        if (!current) setSlotId((options.find((o: any) => !o.unavailable_reason) || {}).slot_id || "")
      } else {
        setOpts({ options: [], shipping: null, rfq: false }); setSlotId("")
      }
    }, 250)
    return () => window.clearTimeout(handle)
  }, [team?.id, team?.product, totalQty, zone]) // eslint-disable-line react-hooks/exhaustive-deps

  async function act(op: string, extra: Record<string, unknown> = {}, okText = "Tersimpan.", busyKey = op) {
    setBusy(busyKey); setError("")
    try {
      const r = await patchJson(`/api/merch/team/${id}`, { op, ...extra })
      if (!r.ok) { setError(r.data?.error || "Aksi tim gagal"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function saveUpdate() {
    const r = await act("update", {
      name: editName, payerMode: editPayer, targetQty: editTarget,
      ...(editDesign ? { designId: editDesign } : {}),
    }, "Data tim diperbarui. Persetujuan harga lama dibatalkan.")
    if (r) setQuote(null)
  }

  async function rotateInvite() {
    setBusy("rotate"); setError("")
    try {
      const r = await patchJson(`/api/merch/team/${id}`, { op: "rotate" })
      if (!r.ok) { setError(r.data?.error || "Gagal membuat tautan undangan"); return }
      const link = `${window.location.origin}/merch/join/${r.data.inviteToken}`
      setInviteLink(link); setCopied(false)
      show("ok", "Tautan undangan baru dibuat (berlaku 72 jam).");
    } finally { setBusy("") }
  }

  async function copyInvite() {
    if (!inviteLink) return
    try { await navigator.clipboard.writeText(inviteLink); setCopied(true) } catch { setCopied(false) }
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault()
    setBusy("add"); setError("")
    try {
      const r = await postJson(`/api/merch/team/${id}/members`, {
        display_name: mName.trim(), number: nameNumber ? mNumber.trim() : undefined, size: mSize, qty: mQty,
      })
      if (!r.ok) { setError(r.data?.error || "Gagal menambah anggota"); return }
      show("ok", "Anggota ditambahkan ke roster.")
      setMName(""); setMNumber(""); setMQty(1)
      await load()
    } finally { setBusy("") }
  }

  async function removeMember(memberId: string) {
    setBusy("rm:" + memberId); setError("")
    try {
      const r = await api(`/api/merch/team/${id}/members?memberId=${encodeURIComponent(memberId)}`, { method: "DELETE" })
      if (!r.ok) { setError(r.data?.error || "Gagal menghapus anggota"); return }
      show("ok", "Anggota dihapus dari roster.")
      await load()
    } finally { setBusy("") }
  }

  async function approve() {
    if (!slotId) { setError("Pilih vendor/slot produksi terlebih dahulu."); return }
    const r = await act("approve", { zone, slotId, sponsorProposalId: sponsorProposalId || undefined, payerMode: editPayer }, "Persetujuan harga tersimpan.", "approve")
    if (r) setQuote(null)
  }

  async function requestQuote() {
    setBusy("quote"); setQuoteError("")
    try {
      if (totalQty < 1) { setQuoteError("Roster masih kosong."); return }
      if (!slotId) { setQuoteError("Pilih vendor/slot produksi terlebih dahulu."); return }
      const r = await postJson("/api/merch/quote", {
        kind: "team", teamId: id, qty: totalQty, zone, slotId,
        sponsorProposalId: sponsorProposalId || undefined,
      })
      if (!r.ok) { setQuoteError(r.data?.error || "Penawaran tim belum dapat dihitung"); return }
      setQuote(r.data.quote)
      show("ok", "Penawaran tim resmi dibuat. Berlaku 15 menit.")
    } finally { setBusy("") }
  }

  if (loading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat tim…</div></div>
  if (needLogin) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk untuk mengelola tim" /></div>
  if (!team) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <StateMessage
          kind="error"
          title="Tim tidak ditemukan"
          message={error || "Tim ini tidak bisa ditemukan atau kamu tidak punya akses ke halaman ini."}
          actionHref="/merch/team/new"
          actionLabel="Buat tim baru"
        />
      </div>
    )
  }

  const locked = !!team.locked

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 14 }}>
        <div>
          <div className="m-kicker">Tim</div>
          <h1 className="m-h2" style={{ margin: "4px 0" }}>{team.name}</h1>
          <div className="m-row" style={{ gap: 8 }}>
            <span className="m-pill">{team.product}</span>
            <span className="m-pill">Pembayar: {team.payer_mode}</span>
            <span className="m-pill m-pill-lime">{totalQty}/{team.target_qty} pcs</span>
            {locked ? <span className="m-pill m-pill-warn">Terkunci</span> : <span className="m-pill">Terbuka</span>}
            {team.approved_at ? <span className="m-pill m-pill-ok">Harga disetujui {fmtDate(team.approved_at)}</span> : <span className="m-pill">Belum disetujui</span>}
          </div>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/my" className="m-btn">Akun saya</Link>
          <Link href="/merch/team/new" className="m-btn">Tim baru</Link>
        </div>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
        <div className="m-stack">
          <div className="m-card m-stack">
            <div className="m-panel-title">
              <h2 className="m-h3">Roster ({members.length} anggota · {totalQty} pcs)</h2>
              <div className="m-btn-row">
                {!locked ? (
                  <button type="button" className="m-btn m-btn-primary m-btn-sm" disabled={busy === "lock" || members.length === 0} onClick={() => act("lock", {}, "Daftar tim dikunci. Keanggotaan tidak bisa diubah.", "lock")}>
                    {busy === "lock" ? "Mengunci…" : "Kunci daftar"}
                  </button>
                ) : (
                  <button type="button" className="m-btn m-btn-sm" disabled={busy === "unlock"} onClick={() => act("unlock", {}, "Kunci dibuka. Minta persetujuan harga ulang sebelum memesan.", "unlock")}>
                    {busy === "unlock" ? "Membuka…" : "Buka kunci"}
                  </button>
                )}
              </div>
            </div>
            {members.length === 0 && <div className="m-empty">Belum ada anggota. Tambahkan manual atau bagikan tautan undangan.</div>}
            {members.length > 0 && (
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Nama</th>{nameNumber && <th>No</th>}<th>Ukuran</th><th>Qty</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {members.map((m: any) => (
                      <tr key={m.id}>
                        <td><strong>{m.display_name}</strong>{m.user_id && <div className="m-small m-muted">via tautan</div>}</td>
                        {nameNumber && <td>{m.number || "-"}</td>}
                        <td>{m.size}</td>
                        <td>{m.qty}</td>
                        <td>{m.paid ? <span className="m-pill m-pill-ok">lunas</span> : <span className="m-pill">belum</span>}</td>
                        <td>
                          {!locked && <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === "rm:" + m.id} onClick={() => removeMember(m.id)}>Hapus</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!locked && (
              <>
                <hr className="m-divider" />
                <form className="m-stack" onSubmit={addMember}>
                  <div className="m-label">Tambah anggota manual (belum punya akun)</div>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="m-name">Nama punggung</label>
                      <input id="m-name" className="m-input" maxLength={12} value={mName} onChange={e => setMName(e.target.value)} placeholder="2–12 huruf" required />
                    </div>
                    {nameNumber && (
                      <div className="m-field">
                        <label htmlFor="m-number">Nomor (1–99)</label>
                        <input id="m-number" className="m-input" inputMode="numeric" maxLength={2} value={mNumber} onChange={e => setMNumber(e.target.value.replace(/[^0-9]/g, ""))} placeholder="opsional" />
                      </div>
                    )}
                    <div className="m-field">
                      <label htmlFor="m-size">Ukuran</label>
                      <select id="m-size" className="m-select" value={mSize} onChange={e => setMSize(e.target.value)}>
                        {SIZES.map(s => <option key={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="m-row">
                    <span className="m-label">Jumlah</span>
                    {[1, 2, 3, 4, 5].map(q => (
                      <button key={q} type="button" className="m-choice" data-active={mQty === q} style={{ width: "auto", padding: "6px 12px", flexDirection: "row" }} onClick={() => setMQty(q)}>{q}</button>
                    ))}
                    <button type="submit" className="m-btn m-btn-primary" disabled={busy === "add"}>{busy === "add" ? "Menambah…" : "Tambah anggota"}</button>
                  </div>
                  <span className="m-small m-muted">Nama dan nomor unik dalam tim; kuota tidak boleh melebihi target {team.target_qty} pcs.</span>
                </form>
              </>
            )}
          </div>

          <div className="m-card m-stack">
            <div className="m-panel-title">
              <h2 className="m-h3">Tautan undangan</h2>
              <span className="m-pill">{team.token_revoked_at ? "Dicabut" : team.token_expires_at && new Date(team.token_expires_at).getTime() > Date.now() ? "Aktif" : "Kedaluwarsa"}</span>
            </div>
            <p className="m-small m-muted" style={{ margin: 0 }}>
              Tautan undangan hanya tampil sekali saat dibuat. Berlaku sampai {team.token_expires_at ? fmtDate(team.token_expires_at) : "-"}. Anggota yang bergabung tidak bisa melihat data pribadi anggota lain.
            </p>
            {inviteLink && (
              <div className="m-row">
                <code className="m-code" style={{ flex: 1 }} data-testid="invite-link">{inviteLink}</code>
                <button type="button" className="m-btn m-btn-sm m-btn-primary" onClick={copyInvite}>{copied ? "Tersalin" : "Salin"}</button>
              </div>
            )}
            <div className="m-btn-row">
              <button type="button" className="m-btn m-btn-primary" disabled={busy === "rotate"} onClick={rotateInvite}>{busy === "rotate" ? "Membuat…" : inviteLink ? "Putar ulang tautan" : "Buat tautan undangan"}</button>
              <button type="button" className="m-btn m-btn-danger" disabled={busy === "revoke"} onClick={() => act("revoke", {}, "Tautan undangan dicabut.", "revoke")}>{busy === "revoke" ? "Mencabut…" : "Cabut tautan"}</button>
            </div>
          </div>

          {orders.length > 0 && (
            <div className="m-card m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Pesanan tim</h2>
              {orders.map((o: any) => (
                <div key={o.id} className="m-row-between m-card m-card-soft" style={{ padding: 12 }}>
                  <div>
                    <strong className="m-small m-mono">#{o.id.slice(0, 8)}</strong>
                    <div className="m-small m-muted">{fmtIdr(o.total_idr)} · {fmtDate(o.created_at)}</div>
                  </div>
                  <div className="m-row">
                    <StatePill state={o.state} />
                    <Link href={`/merch/orders/${o.id}`} className="m-btn m-btn-sm">Detail</Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Pengaturan tim</h2>
            <div className="m-field">
              <label htmlFor="edit-name">Nama tim</label>
              <input id="edit-name" className="m-input" maxLength={80} value={editName} onChange={e => setEditName(e.target.value)} disabled={locked} />
            </div>
            <div className="m-field">
              <div className="m-label">Target jumlah (pcs)</div>
              <Stepper
                id="edit-target"
                value={editTarget}
                onChange={setEditTarget}
                min={Math.max(1, totalQty)}
                max={10000}
                step={1}
                disabled={locked}
                format={n => `${n.toLocaleString("id-ID")} pcs`}
                ariaLabel="Target jumlah tim"
                chips={[12, 24, 50, 100].map(q => ({
                  value: q,
                  label: `${q} pcs`,
                  disabled: q < Math.max(1, totalQty),
                }))}
              />
            </div>
            <div>
              <div className="m-label" style={{ marginBottom: 6 }}>Desain tim</div>
              <div className="m-row" style={{ gap: 8 }}>
                <span className="m-pill">{team.product} · motif {Number(team.template) + 1}</span>
                <span className="m-swatch" style={{ width: 76, height: 22 }}>
                  {(Array.isArray(team.colors) ? team.colors : paletteOf(0)).map((c: string, i: number) => <span key={i} style={{ background: c }} />)}
                </span>
              </div>
              <select className="m-select" style={{ marginTop: 8 }} value={editDesign} disabled={locked} onChange={e => setEditDesign(e.target.value)} aria-label="Ganti desain tim">
                <option value="">— Tidak ganti desain ({team.product}) —</option>
                {designs.map(d => <option key={d.id} value={d.id}>{d.name} · {d.product} · rev {d.revision}</option>)}
              </select>
            </div>
            <div>
              <div className="m-label" style={{ marginBottom: 6 }}>Metode pembayaran</div>
              <div className="m-choice-grid">
                {[
                  ["Ketua", "Ketua bayar semua"],
                  ["Anggota", "Anggota bayar porsi"],
                  ["Sponsor", "Sponsor menanggung"],
                ].map(([k, label]) => (
                  <button key={k} type="button" className="m-choice" data-active={editPayer === k} disabled={locked} onClick={() => setEditPayer(k)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="m-btn-row">
              <button type="button" className="m-btn m-btn-primary" disabled={locked || busy === "update"} onClick={saveUpdate}>{busy === "update" ? "Menyimpan…" : "Simpan perubahan"}</button>
              {locked && <span className="m-small m-muted">Buka kunci untuk mengubah data tim.</span>}
            </div>
          </div>

          {ordersClosed ? <OrdersClosedCard designId={team.design_id} qty={totalQty} /> : (
          <div className="m-card m-stack">
            <div className="m-panel-title">
              <h2 className="m-h3">Persetujuan harga &amp; penawaran</h2>
              {team.approved_at ? <span className="m-pill m-pill-ok">Disetujui</span> : <span className="m-pill m-pill-warn">Perlu persetujuan</span>}
            </div>
            <p className="m-small m-muted" style={{ margin: 0 }}>
              Kunci roster terlebih dahulu, pilih vendor dan zona, lalu setujui. Bila roster/vendor berubah, persetujuan lama gugur dan harga harus disetujui ulang.
            </p>
            {!locked && <Alert kind="info">Kunci daftar tim untuk mengaktifkan persetujuan harga.</Alert>}
            <div className="m-form-grid">
              <div className="m-field">
                <label htmlFor="team-zone">Zona pengiriman</label>
                <select id="team-zone" className="m-select" value={zone} onChange={e => setZone(e.target.value)}>
                  {ZONES.map(z => <option key={z}>{z}</option>)}
                </select>
              </div>
              <div className="m-field">
                <label>Estimasi</label>
                <div className="m-input" style={{ background: "var(--m-bg)", color: "var(--m-ink-2)" }}>
                  {fmtIdr(estimateUnitIdr({ product: team.product, qty: Math.max(1, totalQty) }))}/pcs × {totalQty}
                </div>
              </div>
            </div>
            <div>
              <div className="m-label" style={{ marginBottom: 6 }}>Mitra pembuat jersey</div>
              {(opts.options || []).length === 0 ? (
                <div className="m-empty">Belum ada layanan vendor yang cocok untuk {team.product} sejumlah {totalQty} pcs di zona {zone}.</div>
              ) : (
                <div className="m-choice-grid-wide">
                  {(opts.options || []).map((o: any) => (
                    <button key={`${o.vendor_id}-${o.service_id}`} type="button" className="m-choice" disabled={!!o.unavailable_reason}
                      data-active={slotId === o.slot_id && !o.unavailable_reason} onClick={() => setSlotId(o.slot_id)}>
                      <span className="m-row-between">
                        <strong>{o.vendor_name}</strong>
                        {o.unavailable_reason ? <span className="m-pill m-pill-danger">Tersedia?</span> : <span className="m-pill m-pill-ok">{o.recommended ? "Direkomendasikan · " : ""}{fmtIdr(o.unit_idr)}/pcs</span>}
                      </span>
                      <small>sisa {o.remaining} pcs · lead {o.lead_days} hari · tiba {o.etc_min_days}–{o.etc_max_days} hari</small>
                      {o.unavailable_reason && <small style={{ color: "var(--m-warn)" }}>{o.unavailable_reason}</small>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="m-label" style={{ marginBottom: 6 }}>Subsidi sponsor (opsional)</div>
              <div className="m-choice-grid-wide">
                <button type="button" className="m-choice" data-active={!sponsorProposalId} onClick={() => setSponsorProposalId("")}>
                  Tanpa sponsor
                  <small>Tagihan penuh ke tim</small>
                </button>
                {proposals.map((p: any) => (
                  <button key={p.id} type="button" className="m-choice" data-active={sponsorProposalId === p.id} onClick={() => setSponsorProposalId(p.id)}>
                    {p.org_name} · {fmtIdr(p.subsidy_idr)}
                    <small>Posisi {p.placement} · disetujui admin{team.payer_mode === "Sponsor" ? " · wajib untuk mode Sponsor" : ""}</small>
                  </button>
                ))}
              </div>
              {proposals.length === 0 && <span className="m-small m-muted">Belum ada proposal sponsor disetujui yang ditautkan ke tim ini.</span>}
            </div>
            <div className="m-btn-row">
              <button type="button" className="m-btn m-btn-primary" disabled={!locked || !slotId || busy === "approve"} onClick={approve}>
                {busy === "approve" ? "Menyetujui…" : "Setujui harga tim"}
              </button>
              <button type="button" className="m-btn" disabled={!team.approved_at || !slotId || busy === "quote"} onClick={requestQuote}>
                {busy === "quote" ? "Menghitung…" : "Minta penawaran resmi"}
              </button>
            </div>
            {quoteError && <Alert kind="error">{quoteError}</Alert>}
            {quote && (
              <div className="m-card m-card-lime m-stack">
                <div className="m-row-between">
                  <strong>Penawaran resmi</strong>
                  <span className="m-pill">Berlaku s/d {fmtDate(quote.expires_at)}</span>
                </div>
                <div className="m-summary">
                  <div className="m-summary-row"><span>{quote.qty} pcs × {fmtIdr(quote.unit_idr)}</span><span>{fmtIdr(quote.subtotal_idr)}</span></div>
                  <div className="m-summary-row"><span>Ongkir</span><span>{fmtIdr(quote.shipping_idr)}</span></div>
                  {Number(quote.sponsor_idr) > 0 && <div className="m-summary-row"><span>Subsidi sponsor</span><span>− {fmtIdr(quote.sponsor_idr)}</span></div>}
                  <div className="m-summary-row m-total"><span>Total</span><span>{fmtIdr(quote.total_idr)}</span></div>
                </div>
                <div className="m-table-wrap">
                  <table className="m-table">
                    <thead><tr><th>Pembayar</th><th>Porsi</th></tr></thead>
                    <tbody>
                      {(quote.parts || []).map((p: any, i: number) => (
                        <tr key={p.part_key || i}><td>{p.payer_label}</td><td>{fmtIdr(p.amount_idr)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Link href={`/merch/checkout?quoteId=${quote.id}`} className="m-btn m-btn-primary m-btn-block">Lanjut ke checkout →</Link>
              </div>
            )}
          </div>
          )}

          <div className="m-card">
            <div className="m-kit-stage" style={{ border: "none", padding: 0 }}>
              <KitPreview spec={{ product: team.product, template: Number(team.template), colors: team.colors, font: Number(team.font), collar: team.collar, sleeve: team.sleeve, art: team.art }} />
              <span className="m-small m-muted">Pratinjau desain tim ({team.product}). Nama/nomor per anggota dicetak dari roster.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Pengganti panel harga selama pemesanan desain studio baru belum dibuka. */
function OrdersClosedCard({ designId, qty }: { designId: string; qty: number }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle")
  const [error, setError] = useState("")
  async function join() {
    setState("busy"); setError("")
    const r = await postJson("/api/merch/waitlist", { designId, qty })
    if (!r.ok) { setError(r.data?.error || "Belum bisa didaftarkan. Coba lagi."); setState("idle"); return }
    setState("done")
  }
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Pemesanan segera dibuka</h2>
      <p className="m-small m-muted" style={{ margin: 0 }}>
        Kumpulkan dulu nama dan ukuran semua pemain. Begitu desain ini bisa dipesan, kamu tinggal menyetujui harganya. Belum ada yang perlu dibayar.
      </p>
      {state === "done"
        ? <Alert kind="ok">Siap, kamu akan dikabari lewat lonceng notifikasi saat pemesanan dibuka.</Alert>
        : (
          <button type="button" className="m-btn m-btn-primary" disabled={state === "busy" || qty < 1} onClick={join}>
            {state === "busy" ? "Sebentar…" : "Kabari saya"}
          </button>
        )}
      {qty < 1 && <p className="m-small m-muted" style={{ margin: 0 }}>Tambah minimal satu pemain dulu.</p>}
      {error && <Alert kind="error">{error}</Alert>}
    </div>
  )
}
