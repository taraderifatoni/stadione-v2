"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import {
  fmtIdr, fmtDate, Alert, useMe, LoginPrompt, StatePill, SectionHead, KitPreview, designToKit,
} from "../_ui"

const PORTALS = [
  { href: "/merch/team/new", roles: ["buyer", "team_owner"], title: "Tim & undangan", desc: "Buat tim, undang anggota lewat tautan acak, kunci roster, dan pesan kolektif." },
  { href: "/merch/partner", roles: ["vendor_owner", "vendor_operator", "vendor_finance"], title: "Portal vendor", desc: "Kelola layanan, kapasitas slot, penawaran, proof, QC, dan pengiriman." },
  { href: "/merch/admin", roles: ["admin", "auditor"], title: "Konsol admin", desc: "Verifikasi vendor/sponsor/lisensi, moderasi toko, refund, sengketa, payout, peran." },
  { href: "/merch/creator", roles: ["creator"], title: "Hub kreator", desc: "Ajukan lisensi desain dan pantau royalti serta komisi." },
  { href: "/merch/sponsor", roles: ["sponsor"], title: "Portal sponsor", desc: "Kelola profil sponsor, subsidi penempatan logo, dan porsi pembayaran." },
  { href: "/merch/store", roles: ["store_owner"], title: "Toko resmi", desc: "Kelola toko komunitas/kreator, produk, stok, dan pengajuan moderasi." },
]

export default function MyPage() {
  const { me, loading, reload } = useMe()
  const router = useRouter()
  const [error, setError] = useState("")
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => { if (!loading && !me) setError("") }, [loading, me])

  const roleSet = useMemo(() => new Set((me?.roles || []).map((r: any) => r.role)), [me])

  async function signOut() {
    setSigningOut(true)
    try {
      const supabase = createClient()
      await supabase.auth.signOut()
      router.push("/merch")
      router.refresh()
    } finally { setSigningOut(false) }
  }

  if (loading) return <div className="m-wrap"><div className="m-empty">Memuat akun…</div></div>
  if (!me) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <div className="m-kicker">Akun Merch</div>
        <h1 className="m-h2" style={{ margin: "6px 0 14px" }}>Masuk untuk melihat pesanan &amp; desain</h1>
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

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 16 }}>
        <div>
          <div className="m-kicker">Akun Merch</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>{me.user?.name || me.user?.email || "Akun"}</h1>
          <div className="m-row" style={{ gap: 8 }}>
            <span className="m-pill">{me.user?.email}</span>
            {(me.roles || []).map((r: any) => <span key={r.id} className="m-pill m-pill-lime">{r.role}</span>)}
            {me.isAdmin && <span className="m-pill m-pill-ok">admin</span>}
            {me.isAuditor && <span className="m-pill">auditor</span>}
          </div>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>
          <Link href="/merch/team/new" className="m-btn">Tim baru</Link>
          <button type="button" className="m-btn m-btn-danger" disabled={signingOut} onClick={signOut}>{signingOut ? "Keluar…" : "Keluar"}</button>
        </div>
      </div>
      {error && <Alert kind="error">{error}</Alert>}

      <div className="m-grid m-grid-metrics" style={{ marginBottom: 18 }}>
        {[
          ["Pesanan", orders.length],
          ["Desain", designs.length],
          ["Tim", teams.length],
          ["Aset", assets.length],
          ["Lisensi", licenses.length],
        ].map(([label, n]) => (
          <div key={String(label)} className="m-card" style={{ padding: 14 }}>
            <div className="m-kicker">{label}</div>
            <div style={{ fontSize: 26, fontWeight: 900, marginTop: 4 }}>{String(n)}</div>
          </div>
        ))}
      </div>

      <section className="m-section">
        <SectionHead kicker="Portal" title="Ruang kerja sesuai peran Anda" />
        <div className="m-grid m-grid-3">
          {visiblePortals.map(p => (
            <Link key={p.href} href={p.href} className="m-card m-stack" style={{ gap: 6 }}>
              <strong>{p.title}</strong>
              <span className="m-small m-muted">{p.desc}</span>
              <span className="m-link">Buka →</span>
            </Link>
          ))}
          <Link href="/merch/studio/new" className="m-card m-stack" style={{ gap: 6 }}>
            <strong>Studio desain</strong>
            <span className="m-small m-muted">Buat desain atau revisi desain tersimpan.</span>
            <span className="m-link">Buka →</span>
          </Link>
        </div>
      </section>

      <section className="m-section">
        <SectionHead kicker="Pesanan" title="Pesanan saya" desc="Termasuk pesanan di mana Anda adalah pembayar porsi tertentu." />
        {orders.length === 0 ? (
          <div className="m-empty">Belum ada pesanan. <Link href="/merch/studio/new" className="m-link">Mulai dari Studio</Link>.</div>
        ) : (
          <div className="m-table-wrap">
            <table className="m-table">
              <thead><tr><th>ID</th><th>Jenis</th><th>Status</th><th>Total</th><th>Invoice</th><th>Dibuat</th><th /></tr></thead>
              <tbody>
                {orders.map((o: any) => (
                  <tr key={o.id}>
                    <td className="m-mono">{o.id.slice(0, 8)}…</td>
                    <td>{o.kind}</td>
                    <td><StatePill state={o.state} /></td>
                    <td>{fmtIdr(o.total_idr)}</td>
                    <td className="m-mono m-small">{o.invoice || "-"}</td>
                    <td>{fmtDate(o.created_at)}</td>
                    <td><Link href={`/merch/orders/${o.id}`} className="m-btn m-btn-sm">Detail</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="m-section">
        <SectionHead kicker="Desain" title="Desain tersimpan" action={<Link href="/merch/studio/new" className="m-btn m-btn-primary">Desain baru</Link>} />
        {designs.length === 0 ? (
          <div className="m-empty">Belum ada desain tersimpan.</div>
        ) : (
          <div className="m-grid m-grid-products">
            {designs.map((d: any) => (
              <div key={d.id} className="m-product-card">
                <div className="m-product-art">
                  <KitPreview spec={designToKit(d)} />
                </div>
                <div className="m-product-body">
                  <strong>{d.name}</strong>
                  <span className="m-small m-muted">{d.product} · motif {Number(d.template) + 1} · rev {d.revision}</span>
                  <div className="m-row-between">
                    <StatePill state={d.status} />
                    <span className="m-small m-muted">{fmtDate(d.updated_at)}</span>
                  </div>
                  <Link href={`/merch/studio/${d.id}`} className="m-btn m-btn-primary m-btn-block" style={{ marginTop: 6 }}>Ubah di Studio</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="m-section">
        <SectionHead kicker="Tim" title="Tim yang saya pimpin" action={<Link href="/merch/team/new" className="m-btn">Tim baru</Link>} />
        {teams.length === 0 ? (
          <div className="m-empty">Belum ada tim. <Link href="/merch/team/new" className="m-link">Buat tim &amp; undangan</Link>.</div>
        ) : (
          <div className="m-grid m-grid-2">
            {teams.map((t: any) => (
              <Link key={t.id} href={`/merch/team/${t.id}`} className="m-card m-stack" style={{ gap: 6 }}>
                <div className="m-row-between">
                  <strong>{t.name}</strong>
                  <div className="m-row" style={{ gap: 6 }}>
                    {t.locked ? <span className="m-pill m-pill-warn">Terkunci</span> : <span className="m-pill">Terbuka</span>}
                    {t.has_active_invite && <span className="m-pill m-pill-lime">Undangan aktif</span>}
                  </div>
                </div>
                <span className="m-small m-muted">{t.product} · {t.total_qty}/{t.target_qty} pcs · {t.member_count} anggota · pembayar {t.payer_mode}</span>
                <span className="m-small m-muted">{t.approved_at ? "Harga disetujui" : "Harga belum disetujui"} · dibuat {fmtDate(t.created_at)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="m-section">
        <SectionHead kicker="Aset & lisensi" title="Aset privat & lisensi desain" />
        <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Aset ({assets.length})</h2>
            {assets.length === 0 ? <div className="m-empty">Belum ada aset logo/proof.</div> : (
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
            )}
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Lisensi desain ({licenses.length})</h2>
            {licenses.length === 0 ? <div className="m-empty">Belum ada pengajuan lisensi.</div> : licenses.map((l: any) => (
              <div key={l.design_id} className="m-row-between m-card m-card-soft" style={{ padding: 10 }}>
                <div>
                  <strong className="m-small">Desain {String(l.design_id).slice(0, 8)}…</strong>
                  <div className="m-small m-muted">Royalti {l.royalty_pct}%</div>
                </div>
                <StatePill state={l.status} />
              </div>
            ))}
            {sponsor && (
              <Link href="/merch/sponsor" className="m-btn m-btn-sm">Profil sponsor: {sponsor.org_name} ({sponsor.status})</Link>
            )}
            {stores.length > 0 && <Link href="/merch/store" className="m-btn m-btn-sm">Toko saya ({stores.length})</Link>}
          </div>
        </div>
      </section>
    </div>
  )
}
