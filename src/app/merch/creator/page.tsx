"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StateMessage, StatePill, KitPreview, designToKit,
} from "../_ui"

export default function CreatorPage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")
  const [royaltyPct, setRoyaltyPct] = useState(5)
  const [note, setNote] = useState("")
  const [rights, setRights] = useState(false)

  const load = useCallback(async () => {
    const r = await api("/api/merch/creator")
    if (r.ok) setData(r.data)
    else if (r.status !== 401) setError(r.data?.error || "Gagal memuat hub kreator")
    setLoading(false)
  }, [])
  useEffect(() => { if (!meLoading) load() }, [meLoading, load])

  async function submitLicense(designId: string) {
    if (!rights) { setError("Centang konfirmasi hak cipta desain terlebih dahulu."); return }
    setBusy("lic:" + designId); setError("")
    try {
      const r = await postJson("/api/merch/creator", {
        action: "license_submit", designId, rights_attested: true, royalty_pct: royaltyPct, note: note.trim(),
      })
      if (!r.ok) { setError(r.data?.error || "Gagal mengajukan lisensi"); return }
      show("ok", "Lisensi diajukan untuk ditinjau admin.")
      setNote("")
      await load()
    } finally { setBusy("") }
  }

  if (meLoading || loading) return <div className="m-wrap"><div className="m-empty">Memuat hub kreator…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk ke hub kreator" /></div>
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <StateMessage
          kind="error"
          title="Hub kreator belum bisa dibuka"
          message={error || "Data kreator gagal dimuat. Coba lagi sebentar."}
          actionHref="/merch/my"
          actionLabel="Kembali ke akun"
        />
      </div>
    )
  }

  const designs = data.designs || []
  const licenses = data.licenses || []
  const commissions = data.commissions || []
  const licByDesign = new Map<string, any>(licenses.map((l: any) => [l.design_id, l]))

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 14 }}>
        <div>
          <div className="m-kicker">Hub kreator</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>Lisensi desain &amp; royalti</h1>
          <p className="m-small m-muted" style={{ margin: 0 }}>Ajukan desain Anda untuk dilisensikan. Royalti dihitung sekali dari pesanan lunas setelah disetujui admin.</p>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>
          <Link href="/merch/my" className="m-btn">Akun saya</Link>
        </div>
      </div>
      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-grid m-grid-metrics" style={{ marginBottom: 18 }}>
        {[
          ["Desain", designs.length],
          ["Lisensi disetujui", licenses.filter((l: any) => l.status === "approved").length],
          ["Total royalti", fmtIdr(data.royaltyTotal || 0)],
          ["Komisi tercatat", commissions.length],
        ].map(([l, v]) => (
          <div key={String(l)} className="m-card" style={{ padding: 14 }}>
            <div className="m-kicker">{l}</div>
            <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>{String(v)}</div>
          </div>
        ))}
      </div>

      <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Pengaturan pengajuan</h2>
            <div className="m-field">
              <label htmlFor="royalty">Royalti yang diajukan ({royaltyPct}%)</label>
              <input id="royalty" type="range" min={0} max={25} value={royaltyPct} onChange={e => setRoyaltyPct(Number(e.target.value))} />
              <span className="m-small m-muted">Rentang 0–25%.</span>
            </div>
            <div className="m-field">
              <label htmlFor="lic-note">Catatan untuk admin (opsional)</label>
              <input id="lic-note" className="m-input" maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
            </div>
            <label className="m-check">
              <input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} />
              <span>Saya menyatakan desain ini karya saya dan saya berwenang melisensikannya.</span>
            </label>
          </div>

          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Komisi &amp; royalti</h2>
            {commissions.length === 0 ? (
              <StateMessage
                message="Belum ada komisi atau royalti tercatat. Buat dan ajukan desainmu untuk mulai mendapatkan royalti."
                actionHref="/merch/studio/new"
                actionLabel="Buat desain baru"
              />
            ) : (
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Jenis</th><th>Nominal</th><th>Status</th><th>Dibuat</th></tr></thead>
                  <tbody>
                    {commissions.map((c: any) => (
                      <tr key={c.id}>
                        <td>{c.kind}</td><td>{fmtIdr(c.amount_idr)}</td><td><StatePill state={c.status} /></td><td className="m-small">{fmtDate(c.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="m-card m-stack">
          <h2 className="m-h3" style={{ margin: 0 }}>Desain saya ({designs.length})</h2>
          {designs.length === 0 ? (
            <StateMessage
              message="Belum ada desain tersimpan. Buat desain pertamamu di Studio lalu ajukan lisensinya di sini."
              actionHref="/merch/studio/new"
              actionLabel="Buat desain pertama"
            />
          ) : (
            designs.map((d: any) => {
              const lic = licByDesign.get(d.id)
              return (
                <div key={d.id} className="m-card m-card-soft m-stack" style={{ padding: 12 }}>
                  <div className="m-row-between">
                    <div className="m-row" style={{ gap: 10 }}>
                      <div style={{ width: 64 }}>
                        <KitPreview spec={designToKit(d)} />
                      </div>
                      <div>
                        <strong>{d.name}</strong>
                        <div className="m-small m-muted">{d.product} · motif {Number(d.template) + 1} · rev {d.revision}</div>
                      </div>
                    </div>
                    {lic ? <StatePill state={lic.status} /> : <span className="m-pill">Belum dilisensikan</span>}
                  </div>
                  {lic && (
                    <span className="m-small m-muted">Royalti {lic.royalty_pct}% · diajukan {fmtDate(lic.created_at)}{lic.note ? ` · ${lic.note}` : ""}</span>
                  )}
                  {(!lic || ["rejected", "pending"].includes(lic.status)) && (
                    <div className="m-row-between">
                      <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-sm">Edit desain</Link>
                      <button type="button" className="m-btn m-btn-primary m-btn-sm" disabled={busy === "lic:" + d.id || !rights || lic?.status === "pending"}
                        onClick={() => submitLicense(d.id)}>
                        {busy === "lic:" + d.id ? "Mengajukan…" : lic?.status === "pending" ? "Menunggu admin" : lic?.status === "rejected" ? "Ajukan ulang lisensi" : `Ajukan lisensi (${royaltyPct}%)`}
                      </button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
