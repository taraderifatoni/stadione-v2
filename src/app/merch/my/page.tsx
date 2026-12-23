"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import {
  assetKindLabel,
  orderKindLabel,
  orderNextStep,
  payerModeLabel,
  teamNextStep,
} from "@/lib/merch/status-labels"
import {
  fmtIdr,
  fmtDate,
  Alert,
  useMe,
  NeedLogin,
  StatePill,
  SectionHead,
  KitPreview,
  designToKit,
} from "../_ui"
import { Kit3D } from "../_kit3d"
import { HERO_PREVIEW_CAPTION } from "@/lib/merch/look-options"

const PORTALS = [
  { href: "/merch/team/new", roles: ["buyer", "team_owner"], title: "Tim & undangan", desc: "Buat tim, ajak anggota lewat tautan, dan pesan jersey bareng." },
  { href: "/merch/partner", roles: ["vendor_owner", "vendor_operator", "vendor_finance"], title: "Portal mitra produksi", desc: "Kelola layanan, jadwal produksi, penawaran, dan pengiriman." },
  { href: "/merch/admin", roles: ["admin", "auditor"], title: "Kelola admin", desc: "Tinjau mitra, toko resmi, dan pengajuan pengembalian dana." },
  { href: "/merch/creator", roles: ["creator"], title: "Kreator & royalti", desc: "Ajukan lisensi desainmu dan pantau royalti penjualan." },
  { href: "/merch/sponsor", roles: ["sponsor"], title: "Sponsor tim", desc: "Kelola profil sponsor dan pasang logo di jersey tim." },
  { href: "/merch/store", roles: ["store_owner"], title: "Toko resmi", desc: "Kelola etalase toko, produk, dan stok komunitasmu." },
]

export default function MyPage() {
  const { me, loading } = useMe()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    try {
      const supabase = createClient()
      await supabase.auth.signOut()
      router.push("/merch")
      router.refresh()
    } finally { setSigningOut(false) }
  }

  return <MyView me={me} loading={loading} signingOut={signingOut} onSignOut={signOut} />
}

interface MyRole { role: string }
interface MyOrder {
  id: string
  kind?: string
  state?: string
  total_idr?: number
  invoice?: string | null
  created_at?: string
  team_id?: string | null
}
interface MyDesign {
  id: string
  name: string
  product?: string
  template?: number
  revision?: number
  status?: string
  updated_at?: string
  colors?: string[]
  logo_asset_id?: string | null
  font?: number
  collar?: string
  sleeve?: string
  name_text?: string
  number_text?: string
  position?: number
}
interface MyTeam {
  id: string
  name: string
  product?: string
  target_qty?: number
  total_qty?: number
  member_count?: number
  locked?: boolean
  has_active_invite?: boolean
  payer_mode?: string
  approved_at?: string | null
  created_at?: string
}
interface MyAsset {
  id: string
  filename?: string | null
  kind?: string
  width?: number | null
  height?: number | null
  byte_size?: number | null
}
interface MyLicense {
  design_id: string
  royalty_pct?: number
  status?: string
}
interface MyData {
  user?: { id?: string; name?: string | null; email?: string | null }
  roles?: MyRole[]
  orders?: MyOrder[]
  designs?: MyDesign[]
  teams?: MyTeam[]
  assets?: MyAsset[]
  stores?: Array<{ id: string }>
  licenses?: MyLicense[]
  sponsor?: { org_name: string } | null
}

export function MyView({ me, loading = false }: { me: MyData | null; loading?: boolean; signingOut?: boolean; onSignOut?: () => void }) {
  const [error] = useState("")
  const roleSet = useMemo(() => new Set((me?.roles || []).map(r => r.role)), [me])
  const designById = useMemo(
    () => new Map<string, MyDesign>((me?.designs || []).map(d => [d.id, d])),
    [me?.designs],
  )
  const latestOrderByTeam = useMemo(() => {
    const map = new Map<string, MyOrder>()
    for (const o of me?.orders || []) {
      if (o.team_id && !map.has(o.team_id)) map.set(o.team_id, o)
    }
    return map
  }, [me?.orders])

  if (loading) return <div className="m-wrap"><div className="m-empty">Memuat akun…</div></div>
  if (!me) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <div className="m-kicker">Tim &amp; pesanan</div>
        <h1 className="m-h2" style={{ margin: "6px 0 14px" }}>Lihat pesanan &amp; desainmu</h1>
        <NeedLogin title="Masuk ke akun Stadione" />
      </div>
    )
  }

  const orders = me.orders || []
  const designs = me.designs || []
  const teams = me.teams || []
  const assets = me.assets || []
  const stores = me.stores || []
  const licenses = me.licenses || []
  const sponsor = me.sponsor
  const visiblePortals = PORTALS.filter(p => p.roles.length === 0 || p.roles.some(r => roleSet.has(r)))

  const isEmpty = orders.length === 0 && designs.length === 0 && teams.length === 0
  const roleLabel: Record<string, string> = {
    admin: "Admin",
    auditor: "Pemeriksa",
    vendor_owner: "Mitra produksi",
    vendor_operator: "Mitra produksi",
    vendor_finance: "Mitra produksi",
    creator: "Kreator",
    sponsor: "Sponsor",
    store_owner: "Pemilik toko",
  }
  const shownRoles = Array.from(new Set((me.roles || []).map(r => roleLabel[r.role]).filter(Boolean))) as string[]

  return (
    <div className="m-wrap">
      <div className="m-kicker">Tim &amp; pesanan</div>
      <div className="m-row-between" style={{ margin: "10px 0 20px" }}>
        <div>
          <h1 className="m-h2" style={{ margin: "0 0 8px" }}>Halo, {String(me.user?.name || me.user?.email || "kamu").split(" ")[0]}</h1>
          <div className="m-row" style={{ gap: 8 }}>
            {shownRoles.map(r => <span key={r} className="m-pill m-pill-lime">{r}</span>)}
          </div>
        </div>
        {!isEmpty && (
          <div className="m-btn-row">
            <Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>
            <Link href="/merch/team/new" className="m-btn">Tim baru</Link>
          </div>
        )}
      </div>
      {error && <Alert kind="error">{error}</Alert>}

      {isEmpty && (
        <section className="m-hero m-empty-hero" aria-labelledby="m-empty-h">
          <div className="m-hero-grid">
            <div className="m-hero-copy">
              <div className="m-kicker">Mulai dari sini</div>
              <h2 id="m-empty-h" className="m-h1">Bikin jersey<br />timmu<span style={{ color: "var(--crimson)" }}>.</span></h2>
              <p className="m-lead">Pilih motif, atur warna dan nama pemain, lalu kirim ke tim. Harga langsung kelihatan sebelum kamu bayar.</p>
              <div className="m-btn-row" style={{ marginTop: 18 }}>
                <Link href="/merch/studio/new" className="m-btn m-btn-primary m-btn-lg">Mulai desain</Link>
                <Link href="/merch/templates" className="m-btn m-btn-lg">Lihat motif</Link>
              </div>
            </div>
            <div className="m-hero-art">
              <div className="m-kit-stage" style={{ width: "100%", maxWidth: 380 }}>
                <Kit3D spec={{ product: "Bola", template: 3, colors: ["#84102D", "#F8F7F4", "#101010"], name: "TIMMU", number: "10" }} bottom="shorts" outer="none" showControls={false} />
                <span className="m-small m-muted" style={{ textAlign: "center" }}>{HERO_PREVIEW_CAPTION}</span>
              </div>
            </div>
          </div>
        </section>
      )}
      {isEmpty && (
        <div className="m-steps3">
          <div><b>01</b><strong>Desain</strong><p>Pilih motif dan warna di Studio.</p></div>
          <div><b>02</b><strong>Ajak tim</strong><p>Bagikan tautan, anggota isi ukuran sendiri.</p></div>
          <div><b>03</b><strong>Bayar praktis</strong><p>QRIS, e-wallet, atau transfer bank. Boleh patungan.</p></div>
        </div>
      )}

      {visiblePortals.length > 0 && (
        <section className="m-section">
          <SectionHead kicker="Kelola" title="Ruang kerjamu" />
          <div className="m-grid m-grid-3">
            {visiblePortals.map(p => (
              <Link key={p.href} href={p.href} className="m-card m-stack" style={{ gap: 6 }}>
                <h3 className="m-h3" style={{ margin: 0 }}>{p.title}</h3>
                <span className="m-small m-muted">{p.desc}</span>
                <span className="m-link">Buka →</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {orders.length > 0 && (
        <section className="m-section">
          <SectionHead
            kicker="Pesanan"
            title="Pesanan saya"
            desc="Termasuk pesanan satuan, toko resmi, dan pesanan yang kamu bayar bareng tim."
          />
          <div className="m-grid m-grid-2">
            {orders.map(o => {
              const next = orderNextStep(o)
              const detailHref = `/merch/orders/${o.id}`
              return (
                <div key={o.id} className="m-card m-stack" style={{ gap: 10 }}>
                  <div className="m-row-between">
                    <div>
                      <strong className="m-mono">{o.invoice || `#${String(o.id).slice(0, 8)}`}</strong>
                      <div className="m-small m-muted">
                        {orderKindLabel(o.kind)} · {fmtDate(o.created_at)}
                      </div>
                    </div>
                    <StatePill state={o.state} />
                  </div>
                  <div className="m-row-between">
                    <span className="m-small m-muted">Total tagihan</span>
                    <strong>{fmtIdr(o.total_idr)}</strong>
                  </div>
                  <div className="m-next-banner" data-tone={next.tone}>
                    <div className="m-small">
                      <strong>Langkah berikutnya: {next.label}</strong>
                      <div className="m-muted">{next.hint}</div>
                    </div>
                    <div className="m-btn-row">
                      <Link href={next.href} className="m-btn m-btn-primary m-btn-sm">
                        {next.actionLabel}
                      </Link>
                      {next.href !== detailHref && (
                        <Link href={detailHref} className="m-btn m-btn-sm">Detail</Link>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {teams.length > 0 && (
        <section className="m-section">
          <SectionHead
            kicker="Tim"
            title="Tim yang saya pimpin"
            desc="Pantau anggota, kunci daftar pemain, dan lanjutkan ke persetujuan harga."
            action={<Link href="/merch/team/new" className="m-btn">Tim baru</Link>}
          />
          <div className="m-grid m-grid-2">
            {teams.map(t => {
              const latestOrder = latestOrderByTeam.get(t.id) || null
              const next = teamNextStep(t, latestOrder)
              const teamHref = `/merch/team/${t.id}`
              return (
                <div key={t.id} className="m-card m-stack" style={{ gap: 10 }}>
                  <div className="m-row-between">
                    <div>
                      <h3 className="m-h3" style={{ margin: 0 }}>{t.name}</h3>
                      <span className="m-small m-muted">
                        {t.product} · {t.total_qty}/{t.target_qty} pcs · {t.member_count} anggota
                      </span>
                    </div>
                    <div className="m-row" style={{ gap: 6 }}>
                      {t.locked ? <span className="m-pill m-pill-warn">Terkunci</span> : <span className="m-pill">Terbuka</span>}
                      {t.has_active_invite && <span className="m-pill m-pill-lime">Undangan aktif</span>}
                    </div>
                  </div>
                  <span className="m-small m-muted">
                    {payerModeLabel(t.payer_mode)} · dibuat {fmtDate(t.created_at)}
                  </span>
                  <div className="m-next-banner" data-tone={next.tone}>
                    <div className="m-small">
                      <strong>Langkah berikutnya: {next.label}</strong>
                      <div className="m-muted">{next.hint}</div>
                    </div>
                    <div className="m-btn-row">
                      <Link href={next.href} className="m-btn m-btn-primary m-btn-sm">
                        {next.actionLabel}
                      </Link>
                      {next.href !== teamHref && (
                        <Link href={teamHref} className="m-btn m-btn-sm">Buka tim</Link>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {designs.length > 0 && (
        <section className="m-section">
          <SectionHead kicker="Desain" title="Desain tersimpan" action={<Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>} />
          <div className="m-grid m-grid-products">
            {designs.map(d => (
              <div key={d.id} className="m-product-card">
                <div className="m-product-art"><KitPreview spec={designToKit(d)} /></div>
                <div className="m-product-body">
                  <strong>{d.name}</strong>
                  <span className="m-small m-muted">{d.product} · motif {Number(d.template) + 1} · versi {d.revision}</span>
                  <div className="m-row-between">
                    <StatePill state={d.status} />
                    <span className="m-small m-muted">{fmtDate(d.updated_at)}</span>
                  </div>
                  <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-primary m-btn-block" style={{ marginTop: 6 }}>Ubah di Studio</Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(assets.length > 0 || licenses.length > 0 || sponsor || stores.length > 0) && (
        <section className="m-section">
          <SectionHead kicker="Berkas & program" title="Logo, lisensi &amp; toko" />
          <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
            {assets.length > 0 && (
              <div className="m-card m-stack">
                <h3 className="m-h3" style={{ margin: 0 }}>Logo &amp; berkas ({assets.length})</h3>
                <div className="m-table-wrap">
                  <table className="m-table">
                    <thead><tr><th>Nama berkas</th><th>Jenis</th><th>Dimensi</th><th>Ukuran</th></tr></thead>
                    <tbody>
                      {assets.map(a => (
                        <tr key={a.id}>
                          <td>{a.filename || "-"}</td>
                          <td><span className="m-pill">{assetKindLabel(a.kind)}</span></td>
                          <td>{a.width || "?"}×{a.height || "?"}</td>
                          <td>{Math.round(Number(a.byte_size || 0) / 1024)} KB</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {(licenses.length > 0 || sponsor || stores.length > 0) && (
              <div className="m-card m-stack">
                {licenses.length > 0 && <h3 className="m-h3" style={{ margin: 0 }}>Lisensi desain ({licenses.length})</h3>}
                {licenses.map(l => {
                  const des = designById.get(l.design_id)
                  return (
                    <div key={l.design_id} className="m-row-between m-card m-card-soft" style={{ padding: 10 }}>
                      <div>
                        <strong className="m-small">{des?.name || "Desain berlisensi"}</strong>
                        <div className="m-small m-muted">Royalti {l.royalty_pct}%</div>
                      </div>
                      <StatePill state={l.status} />
                    </div>
                  )
                })}
                <div className="m-btn-row">
                  {licenses.length > 0 && <Link href="/merch/creator" className="m-btn m-btn-sm">Buka halaman kreator</Link>}
                  {sponsor && <Link href="/merch/sponsor" className="m-btn m-btn-sm">Sponsor: {sponsor.org_name}</Link>}
                  {stores.length > 0 && <Link href="/merch/store" className="m-btn m-btn-sm">Toko saya ({stores.length})</Link>}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
