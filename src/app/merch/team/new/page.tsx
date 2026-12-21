"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { PRODUCTS, PALETTES, SIZES, ZONES } from "@/lib/merch/catalog"
import { api, postJson, fmtIdr, Alert, NoticeView, useNotice, useMe, LoginPrompt, KitPreview, paletteOf, basePriceOf } from "../../_ui"

const PAYER_MODES = [
  { key: "Ketua", title: "Ketua tim", desc: "Ketua membayar seluruh tagihan tim dalam satu porsi." },
  { key: "Anggota", title: "Anggota", desc: "Setiap anggota membayar porsi proporsional jumlah pcs miliknya." },
  { key: "Sponsor", title: "Sponsor", desc: "Sponsor terverifikasi menanggung subsidi; ketua membayar sisanya." },
] as const

export default function TeamNewPage() {
  const { me, loading } = useMe()
  const { notice, show } = useNotice()
  const router = useRouter()
  const [designs, setDesigns] = useState<any[]>([])
  const [name, setName] = useState("Tim Baru")
  const [designId, setDesignId] = useState("")
  const [product, setProduct] = useState("Bola")
  const [template, setTemplate] = useState(0)
  const [palette, setPalette] = useState(0)
  const [size, setSize] = useState("L")
  const [targetQty, setTargetQty] = useState(12)
  const [payerMode, setPayerMode] = useState<string>("Ketua")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [created, setCreated] = useState<any>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!me) return
    api("/api/merch/designs").then(r => { if (r.ok) setDesigns(r.data.designs || []) })
  }, [me])

  const selectedDesign = useMemo(() => designs.find(d => d.id === designId) || null, [designs, designId])
  const previewSpec = selectedDesign
    ? { product: selectedDesign.product, template: selectedDesign.template, colors: selectedDesign.colors, font: selectedDesign.font, collar: selectedDesign.collar, sleeve: selectedDesign.sleeve }
    : { product, template, colors: paletteOf(palette), font: 0, collar: "Bulat", sleeve: "Pendek" }

  async function createTeam(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError("")
    try {
      const body: Record<string, unknown> = {
        name: name.trim(), targetQty, payerMode,
        ...(designId ? { designId } : { product, template, colors: paletteOf(palette), font: 0, collar: "Bulat", sleeve: "Pendek" }),
      }
      const r = await postJson("/api/merch/team", body)
      if (!r.ok) { setError(r.data?.error || "Gagal membuat tim"); return }
      const team = r.data.team
      const token = r.data.inviteToken
      const link = token ? `${window.location.origin}/merch/join/${token}` : ""
      setCreated({ team, link })
      show("ok", "Tim dibuat dan tautan undangan acak aktif 72 jam.")
    } finally { setBusy(false) }
  }

  async function copyLink() {
    if (!created?.link) return
    try { await navigator.clipboard.writeText(created.link); setCopied(true) } catch { setCopied(false) }
  }

  if (loading) return <div className="m-wrap m-wrap-narrow"><div className="m-empty">Memuat…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><LoginPrompt text="Masuk untuk membuat pesanan tim" /></div>

  return (
    <div className="m-wrap m-wrap-narrow">
      <div className="m-kicker">Pesanan tim</div>
      <h1 className="m-h2" style={{ margin: "6px 0 6px" }}>Buat tim &amp; kumpulkan roster</h1>
      <p className="m-lead" style={{ fontSize: 14 }}>Undang anggota lewat tautan acak, kunci daftar setelah lengkap, lalu minta persetujuan harga server sebelum membagi tagihan.</p>
      <NoticeView notice={notice} />

      {created ? (
        <div className="m-card m-card-lime m-stack" style={{ marginTop: 16 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Tim “{created.team.name}” siap</h2>
          <p className="m-small m-muted" style={{ margin: 0 }}>
            Bagikan tautan undangan ini ke anggota. Tautan hanya ditampilkan sekali; server menyimpan hash-nya dan berlaku 72 jam (dapat dicabut/diputar ulang dari halaman tim).
          </p>
          {created.link && (
            <div className="m-row">
              <code className="m-code" style={{ flex: 1 }} data-testid="invite-link">{created.link}</code>
              <button type="button" className="m-btn m-btn-primary" onClick={copyLink}>{copied ? "Tersalin" : "Salin tautan"}</button>
            </div>
          )}
          <div className="m-btn-row">
            <Link href={`/merch/team/${created.team.id}`} className="m-btn m-btn-primary">Kelola tim →</Link>
            <Link href="/merch/my" className="m-btn">Ke akun saya</Link>
          </div>
        </div>
      ) : (
        <form className="m-card m-stack" style={{ marginTop: 16 }} onSubmit={createTeam}>
          {error && <Alert kind="error">{error}</Alert>}
          <div className="m-form-grid">
            <div className="m-field">
              <label htmlFor="team-name">Nama tim</label>
              <input id="team-name" className="m-input" maxLength={80} value={name} onChange={e => setName(e.target.value)} required />
            </div>
            <div className="m-field">
              <label htmlFor="team-target">Target jumlah (pcs)</label>
              <input id="team-target" className="m-input" type="number" min={1} max={10000} value={targetQty} onChange={e => setTargetQty(Math.max(1, Math.min(10000, Number(e.target.value) || 1)))} required />
              <div className="m-row" style={{ gap: 6, marginTop: 4 }}>
                {[12, 24, 50, 100].map(q => (
                  <button key={q} type="button" className="m-choice" data-active={targetQty === q} style={{ width: "auto", padding: "5px 10px", flexDirection: "row" }} onClick={() => setTargetQty(q)}>{q} pcs</button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="m-label" style={{ marginBottom: 8 }}>Desain tim</div>
            <div className="m-choice-grid-wide">
              <button type="button" className="m-choice" data-active={!designId} onClick={() => setDesignId("")}>
                Desain cepat baru
                <small>Pilih kategori, motif, dan palet di sini</small>
              </button>
              {designs.map(d => (
                <button key={d.id} type="button" className="m-choice" data-active={designId === d.id} onClick={() => setDesignId(d.id)}>
                  {d.name}
                  <small>{d.product} · revisi {d.revision}</small>
                </button>
              ))}
            </div>
            {designs.length === 0 && (
              <p className="m-small m-muted" style={{ marginTop: 8 }}>
                Belum ada desain tersimpan. Buat dulu di <Link href="/merch/studio/new" className="m-link">Studio</Link> atau gunakan desain cepat di bawah.
              </p>
            )}
          </div>

          {!designId && (
            <>
              <div>
                <div className="m-label" style={{ marginBottom: 8 }}>Kategori</div>
                <div className="m-btn-row">
                  {PRODUCTS.map(p => (
                    <button key={p} type="button" className="m-choice" data-active={product === p} style={{ width: "auto", padding: "7px 12px", flexDirection: "row" }} onClick={() => setProduct(p)}>{p}</button>
                  ))}
                </div>
              </div>
              <div className="m-form-grid">
                <div className="m-field">
                  <label htmlFor="team-template">Motif (1–30)</label>
                  <input id="team-template" className="m-input" type="number" min={0} max={29} value={template} onChange={e => setTemplate(Math.max(0, Math.min(29, Number(e.target.value) || 0)))} />
                </div>
                <div className="m-field">
                  <label htmlFor="team-size">Ukuran default</label>
                  <select id="team-size" className="m-select" value={size} onChange={e => setSize(e.target.value)}>
                    {SIZES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <div className="m-label" style={{ marginBottom: 8 }}>Palet warna</div>
                <div className="m-choice-grid">
                  {PALETTES.map((p, i) => (
                    <button key={i} type="button" className="m-choice" data-active={palette === i} onClick={() => setPalette(i)} aria-label={`Palet ${i + 1}`}>
                      <span className="m-swatch">{(p as readonly string[]).map((c, j) => <span key={j} style={{ background: c }} />)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="m-kit-stage" style={{ maxWidth: 260 }}>
            <KitPreview spec={previewSpec as any} />
            <span className="m-small m-muted">Estimasi mulai {fmtIdr(basePriceOf(selectedDesign?.product || product))}/pcs untuk {targetQty} pcs (harga final dari vendor).</span>
          </div>

          <div>
            <div className="m-label" style={{ marginBottom: 8 }}>Metode pembayaran</div>
            <div className="m-choice-grid-wide">
              {PAYER_MODES.map(m => (
                <button key={m.key} type="button" className="m-choice" data-active={payerMode === m.key} onClick={() => setPayerMode(m.key)}>
                  {m.title}
                  <small>{m.desc}</small>
                </button>
              ))}
            </div>
            {payerMode === "Anggota" && <Alert kind="info">Setiap anggota membayar porsi sendiri sesuai jumlah pcs; tidak ada satu anggota yang ditagih total seluruh tim.</Alert>}
            {payerMode === "Sponsor" && <Alert kind="info">Diperlukan proposal sponsor yang sudah disetujui admin dan ditautkan ke tim ini sebelum penawaran dapat dibuat.</Alert>}
          </div>

          <div className="m-btn-row">
            <button type="submit" className="m-btn m-btn-primary m-btn-lg" disabled={busy}>{busy ? "Membuat tim…" : "Buat tim & tautan undangan"}</button>
            <Link href="/merch/my" className="m-btn">Batal</Link>
          </div>
        </form>
      )}
    </div>
  )
}
