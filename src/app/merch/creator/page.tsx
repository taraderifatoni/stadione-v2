"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  commissionKindLabel,
  creatorLicenseSummary,
  creatorRoyaltyExample,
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
  KitPreview,
  designToKit,
} from "../_ui"

const ROYALTY_PRESETS = [5, 10, 15, 20]

interface CreatorDesign {
  id: string
  name: string
  product?: string
  template?: number
  revision?: number
  colors?: string[]
  font?: number
  collar?: string
  sleeve?: string
  name_text?: string
  number_text?: string
  position?: number
}

interface CreatorLicense {
  design_id: string
  status: string
  royalty_pct: number
  note?: string | null
  created_at?: string
}

interface CreatorCommission {
  id: string
  kind: string
  amount_idr: number
  status: string
  created_at?: string
}

interface CreatorPayload {
  designs: CreatorDesign[]
  licenses: CreatorLicense[]
  commissions: CreatorCommission[]
  royaltyTotal?: number
}

export default function CreatorPage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<CreatorPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")
  const [royaltyPct, setRoyaltyPct] = useState(10)
  const [note, setNote] = useState("")
  const [rights, setRights] = useState(false)

  const load = useCallback(async () => {
    const r = await api("/api/merch/creator")
    if (r.ok) setData(r.data)
    else if (r.status !== 401) setError(r.data?.error || "Gagal memuat halaman kreator")
    setLoading(false)
  }, [])
  useEffect(() => { if (!meLoading) load() }, [meLoading, load])

  async function submitLicense(designId: string) {
    if (!rights) {
      setError("Centang pernyataan bahwa desain ini karya aslimu terlebih dahulu.")
      document.getElementById("rights-check")?.scrollIntoView({ behavior: "smooth", block: "center" })
      return
    }
    setBusy("lic:" + designId); setError("")
    try {
      const r = await postJson("/api/merch/creator", {
        action: "license_submit",
        designId,
        rights_attested: true,
        royalty_pct: royaltyPct,
        note: note.trim(),
      })
      if (!r.ok) { setError(r.data?.error || "Gagal mengajukan lisensi"); return }
      show("ok", "Lisensi berhasil diajukan! Tim Stadione akan segera meninjau desainmu.")
      setNote("")
      await load()
    } finally { setBusy("") }
  }

  if (meLoading || loading) return <div className="m-wrap"><div className="m-empty">Memuat halaman kreator…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk ke ruang kreator" /></div>
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <StateMessage
          kind="error"
          title="Halaman kreator belum bisa dibuka"
          message={error || "Data kreator gagal dimuat. Coba muat ulang sebentar lagi."}
          actionHref="/merch/my"
          actionLabel="Kembali ke akun"
        />
      </div>
    )
  }

  const designs = data.designs || []
  const licenses = data.licenses || []
  const commissions = data.commissions || []
  const licByDesign = new Map<string, CreatorLicense>(licenses.map(l => [l.design_id, l]))
  const example = creatorRoyaltyExample(royaltyPct, 100_000)

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 14 }}>
        <div>
          <div className="m-kicker">Kreator Merch</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>Lisensi desain &amp; royalti</h1>
          <p className="m-small m-muted" style={{ margin: 0 }}>
            Ubah karya desainmu jadi penghasilan. Daftarkan lisensi sekali, terima royalti otomatis setiap kali desainmu terjual.
          </p>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>
          <Link href="/merch/store" className="m-btn">Toko resmi</Link>
        </div>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      <div className="m-explainer" style={{ marginBottom: 18 }}>
        <div className="m-kicker">Apa itu lisensi kreator?</div>
        <h2 className="m-h3" style={{ margin: 0 }}>Karyamu dipakai komunitas, kamu terima bagian dari tiap penjualan</h2>
        <p className="m-small" style={{ margin: 0, color: "var(--m-ink-2)", maxWidth: "74ch" }}>
          Dengan lisensi kreator, kamu memberi izin resmi agar desainmu bisa diproduksi di Stadione Merch. Setelah disetujui tim Stadione, setiap pesanan lunas yang memakai desainmu otomatis mencatat royalti untukmu — tanpa perlu urus cetak atau kirim barang.
        </p>
        <div className="m-card m-card-soft m-small" style={{ padding: "10px 12px" }}>
          <strong>Contoh perhitungan:</strong> {example.text} (dengan royalti {example.pct}%).
        </div>
      </div>

      <div className="m-grid m-grid-metrics" style={{ marginBottom: 18 }}>
        {[
          ["Desain tersimpan", designs.length],
          ["Lisensi disetujui", licenses.filter(l => l.status === "approved").length],
          ["Menunggu tinjauan", licenses.filter(l => l.status === "pending").length],
          ["Total royalti", fmtIdr(data.royaltyTotal || 0)],
          ["Riwayat komisi", commissions.length],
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
            <h2 className="m-h3" style={{ margin: 0 }}>Atur pengajuan lisensi</h2>
            <p className="m-small m-muted" style={{ margin: 0 }}>
              Tentukan besaran royalti dan centang pernyataan karya asli, lalu pilih desain yang ingin diajukan di sebelah.
            </p>
            <div className="m-field">
              <div className="m-row-between">
                <label htmlFor="royalty">Royalti yang diajukan</label>
                <span className="m-pill m-pill-lime">{royaltyPct}%</span>
              </div>
              <input id="royalty" type="range" min={0} max={25} value={royaltyPct} onChange={e => setRoyaltyPct(Number(e.target.value))} />
              <div className="m-chip-row">
                {ROYALTY_PRESETS.map(p => (
                  <button
                    key={p}
                    type="button"
                    className="m-choice"
                    data-active={royaltyPct === p}
                    aria-pressed={royaltyPct === p}
                    onClick={() => setRoyaltyPct(p)}
                  >
                    {p}%
                  </button>
                ))}
              </div>
              <div className="m-card m-card-soft m-small" style={{ padding: "10px 12px" }}>
                <strong>{example.text}</strong>
                <div className="m-muted" style={{ marginTop: 2 }}>Pilihan royalti tersedia antara 0% sampai 25%.</div>
              </div>
            </div>
            <div className="m-field">
              <label htmlFor="lic-note">Catatan untuk peninjau (opsional)</label>
              <input id="lic-note" className="m-input" maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="Misal: inspirasi motif atau konsep warna" />
            </div>
            <label id="rights-check" className="m-check">
              <input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} />
              <span>Saya menyatakan desain ini karya asli saya sendiri dan saya berhak melisensikannya.</span>
            </label>
          </div>

          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Riwayat royalti &amp; komisi</h2>
            {commissions.length === 0 ? (
              <StateMessage
                title="Belum ada royalti tercatat"
                message="Royalti akan muncul otomatis di sini setiap kali desain berlisensimu laku terjual dan dibayar lunas."
                actionHref="/merch/studio/new"
                actionLabel="Buat desain baru"
              />
            ) : (
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Jenis</th><th>Nominal</th><th>Status</th><th>Tanggal</th></tr></thead>
                  <tbody>
                    {commissions.map(c => (
                      <tr key={c.id}>
                        <td>{commissionKindLabel(c.kind)}</td>
                        <td><strong>{fmtIdr(c.amount_idr)}</strong></td>
                        <td><StatePill state={c.status} /></td>
                        <td className="m-small">{fmtDate(c.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="m-card m-stack">
          <div className="m-panel-title" style={{ marginBottom: 0 }}>
            <h2 className="m-h3" style={{ margin: 0 }}>Desain saya ({designs.length})</h2>
            <Link href="/merch/studio/new" className="m-btn m-btn-sm">Buat desain</Link>
          </div>
          {designs.length === 0 ? (
            <StateMessage
              title="Belum ada desain tersimpan"
              message="Buat desain pertamamu di Studio, lalu kembali ke halaman ini untuk mengajukan lisensi kreator."
              actionHref="/merch/studio/new"
              actionLabel="Buat desain pertama"
            />
          ) : (
            designs.map(d => {
              const lic = licByDesign.get(d.id)
              const summary = creatorLicenseSummary(lic?.status, lic?.note)
              const licExample = lic ? creatorRoyaltyExample(Number(lic.royalty_pct || 0)) : null
              return (
                <div key={d.id} className="m-card m-card-soft m-stack" style={{ padding: 14 }}>
                  <div className="m-row-between">
                    <div className="m-row" style={{ gap: 10 }}>
                      <div style={{ width: 64 }}>
                        <KitPreview spec={designToKit(d)} />
                      </div>
                      <div>
                        <strong>{d.name}</strong>
                        <div className="m-small m-muted">{d.product} · motif {Number(d.template) + 1} · versi {d.revision}</div>
                      </div>
                    </div>
                    <Pill tone={summary.tone}>{summary.headline}</Pill>
                  </div>

                  <StatusSteps steps={summary.steps} compact />

                  <div className="m-next-banner" data-tone={summary.tone}>
                    <div className="m-small">
                      <div>{summary.description}</div>
                      {lic && licExample && (
                        <div className="m-muted" style={{ marginTop: 4 }}>
                          Royalti {lic.royalty_pct}% ({licExample.text}) · diajukan {fmtDate(lic.created_at)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="m-btn-row">
                    {lic?.status === "approved" ? (
                      <>
                        <Link href="/merch/store" className="m-btn m-btn-primary m-btn-sm">Pasang di Toko Resmi</Link>
                        <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-sm">Lihat desain</Link>
                      </>
                    ) : lic?.status === "pending" ? (
                      <>
                        <Link href="/merch/studio/new" className="m-btn m-btn-primary m-btn-sm">Buat desain lain</Link>
                        <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-sm">Lihat desain</Link>
                      </>
                    ) : lic?.status === "rejected" ? (
                      <>
                        <button
                          type="button"
                          className="m-btn m-btn-primary m-btn-sm"
                          disabled={busy === "lic:" + d.id || !rights}
                          onClick={() => submitLicense(d.id)}
                        >
                          {busy === "lic:" + d.id ? "Mengajukan…" : `Ajukan ulang lisensi (${royaltyPct}%)`}
                        </button>
                        <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-sm">Perbaiki desain</Link>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="m-btn m-btn-primary m-btn-sm"
                          disabled={busy === "lic:" + d.id || !rights}
                          onClick={() => submitLicense(d.id)}
                        >
                          {busy === "lic:" + d.id ? "Mengajukan…" : `Ajukan lisensi (${royaltyPct}%)`}
                        </button>
                        <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-sm">Ubah desain</Link>
                      </>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
