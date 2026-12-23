"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import {
  fmtIdr, fmtDate, Alert, useMe, LoginPrompt, StatePill, SectionHead, KitPreview, designToKit,
} from "../_ui"
import { Kit3D } from "../_kit3d"

const PORTALS = [
  { href: "/merch/team/new", roles: ["buyer", "team_owner"], title: "Tim & undangan", desc: "Buat tim, ajak anggota lewat tautan, dan pesan jersey bareng." },
  { href: "/merch/partner", roles: ["vendor_owner", "vendor_operator", "vendor_finance"], title: "Portal vendor", desc: "Kelola layanan, slot produksi, penawaran, dan pengiriman." },
  { href: "/merch/admin", roles: ["admin", "auditor"], title: "Konsol admin", desc: "Verifikasi mitra, moderasi toko, dan urus refund." },
  { href: "/merch/creator", roles: ["creator"], title: "Hub kreator", desc: "Ajukan lisensi desainmu dan pantau penghasilanmu." },
  { href: "/merch/sponsor", roles: ["sponsor"], title: "Portal sponsor", desc: "Kelola profil sponsor dan penempatan logo di jersey tim." },
  { href: "/merch/store", roles: ["store_owner"], title: "Toko resmi", desc: "Kelola toko, produk, dan stok komunitasmu." },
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

export function MyView({ me, loading = false }: { me: any; loading?: boolean; signingOut?: boolean; onSignOut?: () => void }) {
  const [error] = useState("")
  const roleSet = useMemo(() => new Set((me?.roles || []).map((r: any) => r.role)), [me])
  if (loading) return <div className="m-wrap"><div className="m-empty">Memuat akun…</div></div>
  if (!me) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <div className="m-kicker">Akun Merch</div>
        <h1 className="m-h2" style={{ margin: "6px 0 14px" }}>Masuk untuk lihat pesanan &amp; desainmu</h1>
        <LoginPrompt text="Masuk dengan Google atau akun Stadione" />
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
  const roleLabel: Record<string, string> = { admin: "Admin", auditor: "Auditor", vendor_owner: "Vendor", vendor_operator: "Vendor", vendor_finance: "Vendor", creator: "Kreator", sponsor: "Sponsor", store_owner: "Toko" }
  const shownRoles = Array.from(new Set((me.roles || []).map((r: any) => roleLabel[r.role]).filter(Boolean))) as string[]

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
                <span className="m-small m-muted" style={{ textAlign: "center" }}>Geser untuk memutar. Celana hanya untuk dilihat.</span>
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
          <SectionHead kicker="Pesanan" title="Pesanan saya" desc="Termasuk pesanan yang kamu bayar bersama tim." />
          <div className="m-table-wrap">
            <table className="m-table">
              <thead><tr><th>Pesanan</th><th>Jenis</th><th>Status</th><th>Total</th><th>Dibuat</th><th /></tr></thead>
              <tbody>
                {orders.map((o: any) => (
                  <tr key={o.id}>
                    <td className="m-mono">{o.invoice || o.id.slice(0, 8)}</td>
                    <td>{o.kind}</td>
                    <td><StatePill state={o.state} /></td>
                    <td>{fmtIdr(o.total_idr)}</td>
                    <td>{fmtDate(o.created_at)}</td>
                    <td><Link href={`/merch/orders/${o.id}`} className="m-btn m-btn-sm">Detail</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {designs.length > 0 && (
        <section className="m-section">
          <SectionHead kicker="Desain" title="Desain tersimpan" action={<Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>} />
          <div className="m-grid m-grid-products">
            {designs.map((d: any) => (
              <div key={d.id} className="m-product-card">
                <div className="m-product-art"><KitPreview spec={designToKit(d)} /></div>
                <div className="m-product-body">
                  <strong>{d.name}</strong>
                  <span className="m-small m-muted">{d.product} · motif {Number(d.template) + 1} · revisi {d.revision}</span>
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

      {teams.length > 0 && (
        <section className="m-section">
          <SectionHead kicker="Tim" title="Tim yang saya pimpin" action={<Link href="/merch/team/new" className="m-btn">Tim baru</Link>} />
          <div className="m-grid m-grid-2">
            {teams.map((t: any) => (
              <Link key={t.id} href={`/merch/team/${t.id}`} className="m-card m-stack" style={{ gap: 6 }}>
                <div className="m-row-between">
                  <h3 className="m-h3" style={{ margin: 0 }}>{t.name}</h3>
                  <div className="m-row" style={{ gap: 6 }}>
                    {t.locked ? <span className="m-pill m-pill-warn">Terkunci</span> : <span className="m-pill">Terbuka</span>}
                    {t.has_active_invite && <span className="m-pill m-pill-lime">Undangan aktif</span>}
                  </div>
                </div>
                <span className="m-small m-muted">{t.product} · {t.total_qty}/{t.target_qty} pcs · {t.member_count} anggota</span>
                <span className="m-small m-muted">{t.approved_at ? "Harga disetujui" : "Harga belum disetujui"} · dibuat {fmtDate(t.created_at)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(assets.length > 0 || licenses.length > 0 || sponsor || stores.length > 0) && (
        <section className="m-section">
          <SectionHead kicker="Berkas" title="Logo & lisensi desain" />
          <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
            {assets.length > 0 && (
              <div className="m-card m-stack">
                <h3 className="m-h3" style={{ margin: 0 }}>Logo &amp; berkas ({assets.length})</h3>
                <div className="m-table-wrap">
                  <table className="m-table">
                    <thead><tr><th>Berkas</th><th>Jenis</th><th>Dimensi</th><th>Ukuran</th></tr></thead>
                    <tbody>
                      {assets.map((a: any) => (
                        <tr key={a.id}>
                          <td>{a.filename || "-"}</td>
                          <td><span className="m-pill">{a.kind}</span></td>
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
                {licenses.map((l: any) => (
                  <div key={l.design_id} className="m-row-between m-card m-card-soft" style={{ padding: 10 }}>
                    <div>
                      <strong className="m-small">Desain {String(l.design_id).slice(0, 8)}</strong>
                      <div className="m-small m-muted">Royalti {l.royalty_pct}%</div>
                    </div>
                    <StatePill state={l.status} />
                  </div>
                ))}
                {sponsor && <Link href="/merch/sponsor" className="m-btn m-btn-sm">Profil sponsor: {sponsor.org_name}</Link>}
                {stores.length > 0 && <Link href="/merch/store" className="m-btn m-btn-sm">Toko saya ({stores.length})</Link>}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
