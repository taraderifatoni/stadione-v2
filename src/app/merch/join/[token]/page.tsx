"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { SIZES } from "@/lib/merch/catalog"
import { api, postJson, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StateMessage, KitPreview } from "../../_ui"

export default function JoinTeamPage() {
  const params = useParams<{ token: string }>()
  const raw = params?.token
  const token = Array.isArray(raw) ? raw[0] : String(raw || "")
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()

  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [name, setName] = useState("")
  const [number, setNumber] = useState("")
  const [size, setSize] = useState("L")
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [joined, setJoined] = useState<any>(null)

  const load = useCallback(async () => {
    const r = await api(`/api/merch/join/${token}`)
    if (!r.ok) {
      setError("Tautan undangan ini sudah tidak berlaku. Minta ketua tim mengirim yang baru.")
      setData(null)
    } else { setData(r.data); setError("") }
    setLoading(false)
  }, [token])

  useEffect(() => { load() }, [load])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError("")
    try {
      const r = await postJson(`/api/merch/join/${token}`, {
        display_name: name.trim(), number: number.trim() || undefined, size, qty,
      })
      if (!r.ok) {
        if (r.status === 401) setError("Sesi berakhir. Silakan masuk kembali.");
        else setError(r.data?.error || "Gagal bergabung ke tim")
        return
      }
      setJoined(r.data)
      show("ok", "Berhasil bergabung ke roster tim.")
      await load()
    } finally { setBusy(false) }
  }

  if (loading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat undangan tim…</div></div>
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <div className="m-kicker">Undangan tim</div>
        <h1 className="m-h2" style={{ margin: "6px 0 14px" }}>Tautan undangan tidak berlaku</h1>
        <StateMessage
          kind="error"
          message={error || "Tautan undangan ini sudah tidak berlaku. Minta ketua tim mengirim yang baru."}
          actionHref="/merch"
          actionLabel="Kembali ke Merch"
        />
      </div>
    )
  }

  const team = data.team
  const roster = data.roster || []
  const totalQty = roster.reduce((s: number, m: any) => s + Number(m.qty || 0), 0)
  const canJoin = !team.locked && totalQty < Number(team.target_qty)

  return (
    <div className="m-wrap m-wrap-narrow">
      <div className="m-kicker">Undangan bergabung</div>
      <h1 className="m-h2" style={{ margin: "6px 0" }}>{team.name}</h1>
      <div className="m-row" style={{ gap: 8, marginBottom: 14 }}>
        <span className="m-pill m-pill-lime">{team.product}</span>
        <span className="m-pill">Target {team.target_qty} pcs</span>
        <span className="m-pill">{totalQty} pcs terisi</span>
        <span className="m-pill">Pembayar: {team.payer_mode}</span>
        {team.locked ? <span className="m-pill m-pill-warn">Roster terkunci</span> : <span className="m-pill">Terbuka</span>}
        <span className="m-pill">Tautan berlaku s/d {fmtDate(team.expires_at)}</span>
      </div>
      <NoticeView notice={notice} />

      <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
        <div className="m-card m-stack">
          <div className="m-kit-stage" style={{ padding: 10 }}>
            <KitPreview spec={{ product: team.product, template: team.template, colors: team.colors, font: team.font, collar: team.collar, sleeve: team.sleeve }} />
          </div>
          <div>
            <div className="m-label" style={{ marginBottom: 6 }}>Roster saat ini ({roster.length} anggota)</div>
            {roster.length === 0 ? <div className="m-empty">Belum ada anggota.</div> : (
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Nama</th>{team.has_name_number && <th>No</th>}<th>Ukuran</th><th>Qty</th></tr></thead>
                  <tbody>
                    {roster.map((m: any, i: number) => (
                      <tr key={i}><td>{m.name}</td>{team.has_name_number && <td>{m.number || "-"}</td>}<td>{m.size}</td><td>{m.qty}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="m-small m-muted" style={{ margin: "8px 0 0" }}>Data pribadi anggota lain (akun/email) tidak ditampilkan.</p>
          </div>
        </div>

        <div className="m-stack">
          {joined ? (
            <div className="m-card m-card-lime m-stack">
              <h2 className="m-h3" style={{ margin: 0 }}>Anda sudah terdaftar</h2>
              <p className="m-small" style={{ margin: 0 }}>
                <strong>{joined.member?.name || joined.member?.display_name}</strong> · ukuran {joined.member?.size} · {joined.member?.qty} pcs.
                Total roster kini {joined.totalQty} pcs.
              </p>
              <Alert kind="info">Ketua tim akan mengunci daftar pemain dan membuat penawaran harga. Bagian pembayaranmu muncul di pesanan.</Alert>
              <div className="m-btn-row">
                <Link href="/merch/my" className="m-btn m-btn-primary">Ke akun saya</Link>
                <Link href="/merch/studio/new" className="m-btn">Buat desain sendiri</Link>
              </div>
            </div>
          ) : !me ? (
            <NeedLogin title="Masuk untuk bergabung ke tim" />
          ) : !canJoin ? (
            <StateMessage
              kind="error"
              title={team.locked ? "Daftar tim sudah dikunci" : "Kuota tim sudah penuh"}
              message={team.locked ? "Ketua tim sudah mengunci daftar pemain, jadi anggota baru belum bisa masuk." : "Kuota pesanan tim ini sudah penuh."}
              actionHref="/merch"
              actionLabel="Kembali ke Merch"
            />
          ) : (
            <form className="m-card m-stack" onSubmit={submit}>
              <h2 className="m-h3" style={{ margin: 0 }}>Isi data cetak Anda</h2>
              <p className="m-small m-muted" style={{ margin: 0 }}>Hanya nama punggung dan nomor yang perlu diketik; pilihan ukuran dan jumlah memakai tombol visual.</p>
              <div className="m-field">
                <label htmlFor="join-name">Nama punggung (2–12 huruf)</label>
                <input id="join-name" className="m-input" maxLength={12} required value={name} onChange={e => setName(e.target.value)} placeholder="Contoh: RIZKY" />
              </div>
              {team.has_name_number && (
                <div className="m-field">
                  <label htmlFor="join-number">Nomor punggung 1–99 (opsional)</label>
                  <input id="join-number" className="m-input" inputMode="numeric" maxLength={2} value={number} onChange={e => setNumber(e.target.value.replace(/[^0-9]/g, ""))} placeholder="1–99" />
                </div>
              )}
              <div>
                <div className="m-label" style={{ marginBottom: 6 }}>Ukuran</div>
                <div className="m-btn-row">
                  {SIZES.map(s => (
                    <button key={s} type="button" className="m-choice" data-active={size === s} style={{ width: "auto", padding: "7px 12px", flexDirection: "row" }} onClick={() => setSize(s)}>{s}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="m-label" style={{ marginBottom: 6 }}>Jumlah (maks 5 pcs per anggota)</div>
                <div className="m-row" style={{ gap: 8 }}>
                  {[1, 2, 3, 4, 5].map(q => (
                    <button key={q} type="button" className="m-choice" data-active={qty === q} style={{ width: 42, alignItems: "center", padding: "7px 0" }} onClick={() => setQty(q)}>{q}</button>
                  ))}
                </div>
              </div>
              <button type="submit" className="m-btn m-btn-primary m-btn-lg" disabled={busy || !name.trim()}>{busy ? "Bergabung…" : "Gabung ke roster tim"}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
