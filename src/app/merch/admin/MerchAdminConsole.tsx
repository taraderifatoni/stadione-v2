"use client"

import { useCallback, useEffect, useState } from "react"
import { AdminShell } from "@/components/admin/AdminShell"
import { AdminPageHeader } from "@/components/admin/AdminUI"
import "../merch-admin-dark.css"
import Link from "next/link"
import {
  api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StateMessage, StatePill, SectionHead,
} from "../_ui"

const STATE_LABEL_FOR_VIEW: Record<string, string> = {
  quoted: "Penawaran", creating: "Membuat invoice", pending: "Menunggu bayar", paid: "Lunas",
  in_production: "Diproduksi", shipped: "Dikirim", delivered: "Diterima", refunded: "Direfund", expired: "Kedaluwarsa",
}
import { AdminRules } from "./_admin-rules"
const BUYER_PAID_STATES = ["paid", "in_production", "shipped", "delivered"]

/** Pembeli dari pesanan: jumlah pesanan, total lunas, dan pesanan terakhir. Hanya ID pembeli, tanpa email. */
function buildBuyers(orders: any[]) {
  const map = new Map<string, { id: string; orders: number; paidIdr: number; last: string }>()
  for (const o of orders) {
    const id = o.buyer_id || "tanpa-id"
    const cur = map.get(id) || { id, orders: 0, paidIdr: 0, last: "" }
    cur.orders += 1
    if (BUYER_PAID_STATES.includes(o.state)) cur.paidIdr += Number(o.total_idr || 0) - Number(o.refunded_idr || 0)
    if (!cur.last || String(o.created_at) > cur.last) cur.last = String(o.created_at || "")
    map.set(id, cur)
  }
  return [...map.values()].sort((a, b) => b.paidIdr - a.paidIdr)
}

/** Tabel pembeli Merch. Nama diambil dari /api/admin/people (khusus admin platform, hanya nama). */
function BuyerTable({ buyers }: { buyers: Array<{ id: string; orders: number; paidIdr: number; last: string }> }) {
  const [names, setNames] = useState<Record<string, string>>({})
  const [nameState, setNameState] = useState<"idle" | "loading" | "failed" | "done">("idle")
  const idsKey = buyers.map((b) => b.id).filter((id) => id !== "tanpa-id").join(",")
  useEffect(() => {
    if (!idsKey) return
    let cancelled = false
    setNameState("loading")
    fetch(`/api/admin/people?ids=${idsKey}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: { names: Record<string, string> }) => {
        if (cancelled) return
        setNames(body.names || {})
        setNameState("done")
      })
      .catch(() => { if (!cancelled) setNameState("failed") })
    return () => { cancelled = true }
  }, [idsKey])
  return (
    <div className="m-card m-stack">
      <h2 className="m-h3" style={{ margin: 0 }}>Pelanggan Merch</h2>
      <p className="m-small" style={{ color: "#9A99A1", margin: 0 }}>
        Pembeli dari pesanan Merch, diurutkan dari total lunas terbesar. Hanya nama, tanpa email.
        {nameState === "failed" && " Nama tidak bisa dimuat untuk akun ini, jadi yang tampil \"Tanpa nama\"."}
      </p>
      <div className="m-table-wrap">
        <table className="m-table">
          <thead><tr><th>Pembeli</th><th>Jumlah pesanan</th><th>Total lunas</th><th>Pesanan terakhir</th></tr></thead>
          <tbody>
            {buyers.map((b) => (
              <tr key={b.id}>
                <td style={{ fontWeight: 700 }}>
                  {b.id === "tanpa-id" ? "Tanpa akun" : nameState === "loading" ? "Memuat…" : (names[b.id] || "Tanpa nama")}
                </td>
                <td>{b.orders}</td>
                <td>{fmtIdr(b.paidIdr)}</td>
                <td>{b.last ? fmtDate(b.last) : "-"}</td>
              </tr>
            ))}
            {buyers.length === 0 && <tr><td colSpan={4}><div className="m-empty">Belum ada pembeli.</div></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const PRODUCTION_STAGES: Array<{ state: string; label: string }> = [
  { state: "paid", label: "Lunas, siap produksi" },
  { state: "in_production", label: "Diproduksi" },
  { state: "shipped", label: "Dikirim" },
  { state: "delivered", label: "Diterima" },
]

export type Tab = "ikhtisar" | "vendor" | "sponsor" | "lisensi" | "toko" | "refund" | "peran" | "pesanan" | "pelanggan" | "audit" | "aturan"

const ROLE_OPTIONS = ["buyer", "vendor_owner", "vendor_operator", "vendor_finance", "admin", "auditor", "creator", "sponsor", "store_owner"]
const VENDOR_ROLES = ["vendor_owner", "vendor_operator", "vendor_finance"]

const SECTION_TITLES: Partial<Record<Tab | "lainnya", { title: string; subtitle: string }>> = {
  ikhtisar: { title: "Konsol Merch", subtitle: "Ringkasan operasi Merch: pesanan, vendor, refund, dan audit" },
  vendor: { title: "Vendor", subtitle: "Vendor produksi, status verifikasi, dan layanan yang ditawarkan" },
  pesanan: { title: "Pesanan & produksi", subtitle: "Pesanan lunas sampai diterima, per tahap atau per vendor" },
  pelanggan: { title: "Pelanggan Merch", subtitle: "Pembeli Merch dan total pembelian lunas" },
  refund: { title: "Refund & sengketa", subtitle: "Permintaan refund dan sengketa yang perlu diputuskan" },
  lainnya: { title: "Lainnya", subtitle: "Sponsor, lisensi desain, toko, peran akses, dan audit" },
}

function MerchAdminConsole({ initialTab = "ikhtisar" }: { initialTab?: Tab | "lainnya" }) {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")
  const [tab, setTab] = useState<Tab>(initialTab === "lainnya" ? "sponsor" : initialTab)
  const [prodView, setProdView] = useState<"tahap" | "vendor">("tahap")

  const [selectedUser, setSelectedUser] = useState<{ id: string; name: string; email: string } | null>(null)
  const [userQuery, setUserQuery] = useState("")
  const [userResults, setUserResults] = useState<Array<{ id: string; name: string; email: string }>>([])
  const [userLoading, setUserLoading] = useState(false)
  const [userDirectory, setUserDirectory] = useState<Record<string, { name: string; email: string }>>({})
  const [roleName, setRoleName] = useState("admin")
  const [roleVendor, setRoleVendor] = useState("")
  const [auditOpen, setAuditOpen] = useState(false)

  const load = useCallback(async () => {
    const r = await api("/api/merch/admin")
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) setData(null)
      else setError(r.data?.error || "Gagal memuat konsol admin")
    } else { setData(r.data); setError("") }
    setLoading(false)
  }, [])

  useEffect(() => { if (!meLoading) load() }, [meLoading, load])

  const isAdmin = !!me?.isAdmin
  const isAuditor = !!me?.isAuditor

  useEffect(() => {
    if (!isAdmin || tab !== "peran") return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      setUserLoading(true)
      const q = userQuery.trim()
      const url = q ? `/api/merch/admin/users?q=${encodeURIComponent(q)}` : "/api/merch/admin/users"
      const r = await api<{ users: Array<{ id: string; name: string; email: string }> }>(url)
      if (cancelled) return
      if (r.ok && Array.isArray(r.data?.users)) {
        setUserResults(r.data.users)
        setUserDirectory(prev => {
          const next = { ...prev }
          for (const u of r.data.users) next[u.id] = { name: u.name, email: u.email }
          return next
        })
      }
      setUserLoading(false)
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isAdmin, tab, userQuery])

  async function act(body: Record<string, unknown>, okText: string, key = String(body.action || "act")) {
    setBusy(key); setError("")
    try {
      const r = await postJson("/api/merch/admin", body)
      if (!r.ok) { setError(r.data?.error || "Aksi admin gagal"); return null }
      show("ok", okText)
      await load()
      return r.data
    } finally { setBusy("") }
  }

  async function submitRole(e: React.FormEvent) {
    e.preventDefault()
    if (!isAdmin) { setError("Hanya admin yang dapat memberi peran"); return }
    if (!selectedUser) { setError("Pilih pengguna dari daftar terlebih dahulu"); return }
    const r = await act({
      action: "role_grant", userId: selectedUser.id, role: roleName,
      ...(VENDOR_ROLES.includes(roleName) ? { vendorId: roleVendor } : {}),
    }, "Peran diberikan.", "rolegrant")
    if (r) { setSelectedUser(null); setUserQuery("") }
  }

  if (meLoading || loading) return <div className="m-wrap"><div className="m-empty">Memuat konsol admin…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk sebagai admin Merch" /></div>
  if (!me.isAdmin && !me.isAuditor) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <StateMessage
          kind="error"
          title="Konsol admin Merch"
          message="Halaman ini khusus untuk tim admin Merch. Akunmu tidak memiliki akses ke sini."
          actionHref="/merch/my"
          actionLabel="Kembali ke akun"
        />
      </div>
    )
  }
  if (!data) {
    return (
      <div className="m-wrap m-wrap-narrow">
        <StateMessage
          kind="error"
          title="Konsol admin belum bisa dibuka"
          message={error || "Data konsol admin gagal dimuat. Coba lagi sebentar."}
          actionHref="/merch/my"
          actionLabel="Kembali ke akun"
        />
      </div>
    )
  }

  const metrics = data.metrics || {}
  const vendors = data.vendors || []
  const buyers = buildBuyers(data.orders || [])
  const services = data.services || []
  const sponsors = data.sponsors || []
  const proposals = data.proposals || []
  const licenses = data.licenses || []
  const designs = data.designs || []
  const stores = data.stores || []
  const storeProducts = data.storeProducts || []
  const refunds = data.refunds || []
  const disputes = data.disputes || []
  const roles = data.roles || []
  const orders = data.orders || []
  const parts = data.parts || []
  const packets = data.packets || []
  const queue = data.queue || []
  const auditLog = data.auditLog || []
  const payouts = data.payouts || []
  const commissions = data.commissions || []

  const designMap = new Map<string, any>(designs.map((d: any) => [d.id, d]))
  const serviceMap = new Map<string, any>(services.map((s: any) => [s.id, s]))
  const orderMap = new Map<string, any>(orders.map((o: any) => [o.id, o]))

  return (
    <div className="m-wrap">
      <AdminPageHeader
        title={(SECTION_TITLES[initialTab] || SECTION_TITLES.ikhtisar)!.title}
        subtitle={(SECTION_TITLES[initialTab] || SECTION_TITLES.ikhtisar)!.subtitle}
        actions={
          <>
            <button type="button" className="m-btn" disabled={busy === "reload"} onClick={async () => { setBusy("reload"); await load(); setBusy("") }}>Muat ulang</button>
            <Link href="/merch/my" className="m-btn">Akun saya</Link>
          </>
        }
      />
      <div className="m-row" style={{ gap: 8, marginTop: -8, marginBottom: 14 }}>
        {data.viewer?.email && <span className="m-pill">{data.viewer.email}</span>}
        {data.viewer?.isAdmin ? <span className="m-pill m-pill-ok">admin</span> : <span className="m-pill">auditor (baca saja)</span>}
      </div>
      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}
      {!isAdmin && <Alert kind="info">Mode auditor: seluruh data dapat dilihat, aksi perubahan dinonaktifkan.</Alert>}

      {initialTab === "ikhtisar" && (<>
      <div className="m-grid m-grid-metrics" style={{ marginBottom: 14 }}>
        {[
          ["Pembayaran belum cocok", metrics.reconcile_open], ["Refund diminta", metrics.refunds_requested],
          ["Sengketa terbuka", metrics.disputes_open], ["Vendor pending", metrics.vendors_pending], ["Proposal pending", metrics.proposals_pending],
        ].map(([label, val]) => (
          <div key={String(label)} className="m-card" style={{ padding: 12, borderLeft: Number(val) > 0 ? "3px solid var(--m-accent)" : undefined }}>
            <div className="m-kicker" style={{ fontSize: 10 }}>{label}</div>
            <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>{String(val ?? 0)}</div>
          </div>
        ))}
      </div>
      <div className="m-card" style={{ padding: 12, marginBottom: 18, display: "flex", flexWrap: "wrap", gap: 18 }}>
        <span className="m-kicker" style={{ fontSize: 10, alignSelf: "center" }}>Ringkasan</span>
        {[
          ["Pesanan", metrics.orders], ["Lunas", metrics.paid_orders], ["Refund", metrics.refunded_orders],
          ["Omzet lunas", fmtIdr(metrics.gross_paid_idr)], ["Sudah direfund", fmtIdr(metrics.refunded_idr)],
        ].map(([label, val]) => (
          <span key={String(label)} style={{ fontSize: 13 }}>
            <span style={{ color: "var(--m-muted)" }}>{label}: </span>
            <strong>{String(val ?? 0)}</strong>
          </span>
        ))}
      </div>

      </>)}
      {initialTab === "lainnya" && (
      <div className="m-tabs" role="tablist">
        {([
          ["sponsor", `Sponsor (${metrics.proposals_pending || 0})`],
          ["lisensi", `Lisensi (${licenses.filter((l: any) => l.status === "pending").length})`], ["toko", `Toko (${stores.filter((s: any) => s.moderation === "pending").length})`],
          ["aturan", `Aturan & CS (${(data.csQueue || []).filter((r: any) => !r.buyer_choice_sent_at).length})`], ["peran", "Peran"], ["audit", "Audit & Retensi"],
        ] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="m-tab" data-active={tab === k} onClick={() => setTab(k as Tab)}>{label}</button>
        ))}
      </div>
      )}

      {tab === "ikhtisar" && initialTab === "ikhtisar" && (
        <div className="m-grid m-grid-2" style={{ alignItems: "start" }}>
          <div className="m-card m-stack">
            <div className="m-row-between">
              <h2 className="m-h3" style={{ margin: 0 }}>Pemesanan studio baru</h2>
              <span className={`m-pill ${data.artOrders?.open ? "m-pill-ok" : "m-pill-warn"}`}>{data.artOrders?.open ? "Dibuka" : "Ditutup"}</span>
            </div>
            <p className="m-small m-muted" style={{ margin: 0 }}>
              {data.artOrders?.waiting || 0} desain menunggu kabar. {data.artOrders?.open
                ? "Kirim kabar supaya pemiliknya bisa langsung memesan."
                : "Tombol kabar aktif setelah pemesanan dibuka di pengaturan server."}
            </p>
            {isAdmin && (
              <div className="m-btn-row">
                <button type="button" className="m-btn m-btn-primary" disabled={!data.artOrders?.open || !data.artOrders?.waiting || busy === "artnotify"}
                  onClick={() => act({ action: "art_waitlist_notify" }, "Kabar terkirim ke semua yang menunggu.", "artnotify")}>
                  {busy === "artnotify" ? "Mengirim…" : "Kabari yang menunggu"}
                </button>
              </div>
            )}
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Pembayaran belum cocok</h2>
            {queue.length === 0 ? <div className="m-empty">Semua pembayaran sudah cocok dengan total pesanan.</div> : (
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Pesanan</th><th>Alasan</th><th>Status</th><th>Diperbarui</th></tr></thead>
                  <tbody>
                    {queue.map((q: any) => (
                      <tr key={q.id}>
                        <td className="m-mono m-small">{String(q.order_id || "").slice(0, 8)}…</td>
                        <td className="m-small">{q.reason || q.kind || "-"}</td>
                        <td><StatePill state={q.status} /></td>
                        <td className="m-small">{fmtDate(q.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {isAdmin && (
              <div className="m-btn-row">
                <button type="button" className="m-btn m-btn-primary" disabled={busy === "expire"}
                  onClick={() => act({ action: "expire_stale" }, "Penawaran & hold kedaluwarsa dibersihkan.", "expire")}>
                  {busy === "expire" ? "Memproses…" : "Bersihkan yang kedaluwarsa"}
                </button>
              </div>
            )}
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Data produksi terbaru</h2>
            {packets.length === 0 ? <div className="m-empty">Belum ada data produksi.</div> : (
              <div className="m-stack" style={{ gap: 8 }}>
                {packets.slice(0, 10).map((p: any) => (
                  <div key={p.order_id} className="m-card m-card-soft m-row-between" style={{ padding: 10 }}>
                    <div>
                      <Link href={`/merch/orders/${p.order_id}`} className="m-link m-small m-mono">#{String(p.order_id).slice(0, 8)}</Link>
                      <div className="m-small m-muted">{p.blocked_reason ? `Tertahan: ${p.blocked_reason}` : "Data produksi lengkap"}</div>
                    </div>
                    <StatePill state={p.blocked_reason ? "pending" : "ok"} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "vendor" && (
        <div className="m-card m-stack">
          <SectionHead kicker="Verifikasi" title="Vendor mitra" desc="Periksa profil produksi layanan sebelum memverifikasi vendor." />
          <div className="m-table-wrap">
            <table className="m-table">
              <thead><tr><th>Vendor</th><th>Kontak</th><th>Kapasitas</th><th>Layanan</th><th>Status</th><th>Keputusan</th></tr></thead>
              <tbody>
                {vendors.map((v: any) => {
                  const svcs = services.filter((s: any) => s.vendor_id === v.id)
                  return (
                    <tr key={v.id}>
                      <td><strong>{v.name}</strong><div className="m-small m-muted m-mono">/{v.slug} · {v.city || "-"}</div></td>
                      <td className="m-small">{v.contact_email || "-"}</td>
                      <td className="m-small">{v.capacity_per_day}/hari<br />lead {v.lead_days} hr</td>
                      <td className="m-small">
                        {svcs.length === 0 ? "-" : svcs.map((s: any) => {
                          const p = s.production_profile || {}
                          const complete = p.fabric && p.color_profile && p.bleed_mm != null && p.dpi != null && p.font_outlined && p.sample_approved && Array.isArray(p.qc_checklist) && p.qc_checklist.length === 3
                          return (
                            <div key={s.id} className="m-row" style={{ gap: 4, marginBottom: 2 }}>
                              <span className="m-pill">{s.category} {fmtIdr(s.unit_idr)}</span>
                              <span className={`m-pill ${complete ? "m-pill-ok" : "m-pill-warn"}`}>{complete ? "profil lengkap" : "profil belum lengkap"}</span>
                            </div>
                          )
                        })}
                      </td>
                      <td><StatePill state={v.status} /></td>
                      <td>
                        {isAdmin && v.status !== "verified" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `v:${v.id}:verified`}
                              onClick={() => act({ action: "vendor_verify", vendorId: v.id, decision: "verified" }, "Vendor diverifikasi.", `v:${v.id}:verified`)}>Verifikasi</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `v:${v.id}:rejected`}
                              onClick={() => act({ action: "vendor_verify", vendorId: v.id, decision: "rejected" }, "Vendor ditolak.", `v:${v.id}:rejected`)}>Tolak</button>
                          </div>
                        )}
                        {isAdmin && v.status === "verified" && (
                          <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `v:${v.id}:suspended`}
                            onClick={() => act({ action: "vendor_verify", vendorId: v.id, decision: "suspended" }, "Vendor disuspend.", `v:${v.id}:suspended`)}>Suspend</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {vendors.length === 0 && <tr><td colSpan={6}><div className="m-empty">Belum ada vendor terdaftar.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "sponsor" && (
        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Profil sponsor</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Organisasi</th><th>Status</th><th>Dibuat</th><th>Keputusan</th></tr></thead>
                <tbody>
                  {sponsors.map((s: any) => (
                    <tr key={s.id}>
                      <td><strong>{s.org_name}</strong></td>
                      <td><StatePill state={s.status} /></td>
                      <td className="m-small">{fmtDate(s.created_at)}</td>
                      <td>
                        {isAdmin && s.status !== "approved" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `sp:${s.id}:a`}
                              onClick={() => act({ action: "sponsor_review", sponsorId: s.id, decision: "approved" }, "Sponsor disetujui.", `sp:${s.id}:a`)}>Setujui</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `sp:${s.id}:r`}
                              onClick={() => act({ action: "sponsor_review", sponsorId: s.id, decision: "rejected" }, "Sponsor ditolak.", `sp:${s.id}:r`)}>Tolak</button>
                          </div>
                        )}
                        {isAdmin && s.status === "approved" && (
                          <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `sp:${s.id}:s`}
                            onClick={() => act({ action: "sponsor_review", sponsorId: s.id, decision: "suspended" }, "Sponsor disuspend.", `sp:${s.id}:s`)}>Suspend</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {sponsors.length === 0 && <tr><td colSpan={4}><div className="m-empty">Belum ada sponsor.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Proposal subsidi</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Sponsor</th><th>Tim</th><th>Penempatan</th><th>Subsidi</th><th>Status</th><th>Keputusan</th></tr></thead>
                <tbody>
                  {proposals.map((p: any) => (
                    <tr key={p.id}>
                      <td className="m-small m-mono">{String(p.sponsor_id).slice(0, 8)}…</td>
                      <td className="m-small m-mono">{p.team_id ? <Link href={`/merch/team/${p.team_id}`} className="m-link">#{String(p.team_id).slice(0, 8)}</Link> : "-"}</td>
                      <td>{p.placement}</td>
                      <td>{fmtIdr(p.subsidy_idr)}</td>
                      <td><StatePill state={p.status} /></td>
                      <td>
                        {isAdmin && p.status === "submitted" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `pr:${p.id}:a`}
                              onClick={() => act({ action: "proposal_review", proposalId: p.id, decision: "approved" }, "Proposal disetujui.", `pr:${p.id}:a`)}>Setujui</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `pr:${p.id}:r`}
                              onClick={() => act({ action: "proposal_review", proposalId: p.id, decision: "rejected" }, "Proposal ditolak.", `pr:${p.id}:r`)}>Tolak</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {proposals.length === 0 && <tr><td colSpan={6}><div className="m-empty">Belum ada proposal sponsor.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "lisensi" && (
        <div className="m-card m-stack">
          <h2 className="m-h3" style={{ margin: 0 }}>Lisensi desain kreator</h2>
          <div className="m-table-wrap">
            <table className="m-table">
              <thead><tr><th>Desain</th><th>Kreator</th><th>Royalti</th><th>Status</th><th>Keputusan</th></tr></thead>
              <tbody>
                {licenses.map((l: any) => (
                  <tr key={l.design_id}>
                    <td>{designMap.get(l.design_id)?.name || String(l.design_id).slice(0, 8) + "…"}</td>
                    <td className="m-small m-mono">{String(l.creator_id).slice(0, 8)}…</td>
                    <td>{l.royalty_pct}%</td>
                    <td><StatePill state={l.status} /></td>
                    <td>
                      {isAdmin && l.status === "pending" && (
                        <div className="m-row" style={{ gap: 4 }}>
                          <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `lic:${l.design_id}:a`}
                            onClick={() => act({ action: "license_review", designId: l.design_id, decision: "approved" }, "Lisensi disetujui.", `lic:${l.design_id}:a`)}>Setujui</button>
                          <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `lic:${l.design_id}:r`}
                            onClick={() => act({ action: "license_review", designId: l.design_id, decision: "rejected" }, "Lisensi ditolak.", `lic:${l.design_id}:r`)}>Tolak</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {licenses.length === 0 && <tr><td colSpan={5}><div className="m-empty">Belum ada pengajuan lisensi.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "toko" && (
        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Moderasi toko</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Toko</th><th>Pemilik</th><th>Moderasi</th><th>Tayang</th><th>Keputusan</th></tr></thead>
                <tbody>
                  {stores.map((s: any) => (
                    <tr key={s.id}>
                      <td><strong>{s.name}</strong><div className="m-small m-muted m-mono">/{s.slug}</div></td>
                      <td className="m-small m-mono">{String(s.owner_id).slice(0, 8)}…</td>
                      <td><StatePill state={s.moderation} /></td>
                      <td>{s.published ? "Ya" : "Tidak"}</td>
                      <td>
                        {isAdmin && s.moderation !== "approved" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `st:${s.id}:a`}
                              onClick={() => act({ action: "store_moderate", storeId: s.id, decision: "approved" }, "Toko disetujui.", `st:${s.id}:a`)}>Setujui</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `st:${s.id}:r`}
                              onClick={() => act({ action: "store_moderate", storeId: s.id, decision: "rejected" }, "Toko ditolak.", `st:${s.id}:r`)}>Tolak</button>
                          </div>
                        )}
                        {isAdmin && s.moderation === "approved" && (
                          <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `st:${s.id}:s`}
                            onClick={() => act({ action: "store_moderate", storeId: s.id, decision: "rejected" }, "Toko diturunkan.", `st:${s.id}:s`)}>Turunkan</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {stores.length === 0 && <tr><td colSpan={5}><div className="m-empty">Belum ada toko.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Moderasi produk toko</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Desain</th><th>Harga</th><th>Stok</th><th>Moderasi</th><th>Keputusan</th></tr></thead>
                <tbody>
                  {storeProducts.map((p: any) => (
                    <tr key={p.id}>
                      <td>{designMap.get(p.design_id)?.name || String(p.design_id).slice(0, 8) + "…"}</td>
                      <td>{fmtIdr(p.price_idr)}<div className="m-small m-muted">dasar {fmtIdr(p.base_cost_idr)}</div></td>
                      <td>{p.stock} {p.preorder ? "(preorder)" : ""}</td>
                      <td><StatePill state={p.moderation} /></td>
                      <td>
                        {isAdmin && p.moderation !== "approved" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `spd:${p.id}:a`}
                              onClick={() => act({ action: "product_moderate", storeProductId: p.id, decision: "approved" }, "Produk disetujui.", `spd:${p.id}:a`)}>Setujui</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `spd:${p.id}:r`}
                              onClick={() => act({ action: "product_moderate", storeProductId: p.id, decision: "rejected" }, "Produk ditolak.", `spd:${p.id}:r`)}>Tolak</button>
                          </div>
                        )}
                        {isAdmin && p.moderation === "approved" && (
                          <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `spd:${p.id}:s`}
                            onClick={() => act({ action: "product_moderate", storeProductId: p.id, decision: "rejected" }, "Produk ditolak.", `spd:${p.id}:s`)}>Turunkan</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {storeProducts.length === 0 && <tr><td colSpan={5}><div className="m-empty">Belum ada produk toko.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "refund" && (
        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Permintaan refund</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Pesanan</th><th>Nominal</th><th>Alasan</th><th>Status</th><th>Dibuat</th><th>Keputusan</th></tr></thead>
                <tbody>
                  {refunds.map((r: any) => (
                    <tr key={r.id}>
                      <td><Link href={`/merch/orders/${r.order_id}`} className="m-link m-mono m-small">#{String(r.order_id).slice(0, 8)}</Link></td>
                      <td>{fmtIdr(r.amount_idr)}</td>
                      <td className="m-small">{r.reason}</td>
                      <td><StatePill state={r.status} /></td>
                      <td className="m-small">{fmtDate(r.created_at)}</td>
                      <td>
                        {isAdmin && r.status === "requested" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `rfd:${r.id}:a`}
                              onClick={() => act({ action: "refund_decide", refundId: r.id, decision: "approve" }, "Refund disetujui dan tercatat.", `rfd:${r.id}:a`)}>Setujui</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `rfd:${r.id}:r`}
                              onClick={() => act({ action: "refund_decide", refundId: r.id, decision: "reject" }, "Refund ditolak.", `rfd:${r.id}:r`)}>Tolak</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {refunds.length === 0 && <tr><td colSpan={6}><div className="m-empty">Belum ada permintaan refund.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Sengketa terbuka</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Pesanan</th><th>Alasan</th><th>Detail</th><th>Status</th><th>Dibuat</th><th>Keputusan</th></tr></thead>
                <tbody>
                  {disputes.map((d: any) => (
                    <tr key={d.id}>
                      <td><Link href={`/merch/orders/${d.order_id}`} className="m-link m-mono m-small">#{String(d.order_id).slice(0, 8)}</Link></td>
                      <td>{d.reason}</td>
                      <td className="m-small">{d.detail || "-"}</td>
                      <td><StatePill state={d.status} /></td>
                      <td className="m-small">{fmtDate(d.created_at)}</td>
                      <td>
                        {isAdmin && d.status === "open" && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `dsp:${d.id}:resolved`}
                              onClick={() => act({ action: "dispute_close", disputeId: d.id, decision: "resolved", resolution: "Diselesaikan admin" }, "Sengketa diselesaikan.", `dsp:${d.id}:resolved`)}>Selesaikan</button>
                            <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === `dsp:${d.id}:rejected`}
                              onClick={() => act({ action: "dispute_close", disputeId: d.id, decision: "rejected", resolution: "Ditolak admin" }, "Sengketa ditolak & payout dilepas.", `dsp:${d.id}:rejected`)}>Tolak</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {disputes.length === 0 && <tr><td colSpan={6}><div className="m-empty">Belum ada sengketa.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "aturan" && <AdminRules data={data} act={act} busy={busy} canEdit={!!data?.viewer?.isAdmin} />}
      {tab === "peran" && (
        <div className="m-card m-stack">
          <h2 className="m-h3" style={{ margin: 0 }}>Peran & akses</h2>
          {isAdmin ? (
            <form className="m-stack" onSubmit={submitRole}>
              <div className="m-form-grid-3">
                <div className="m-field">
                  <label htmlFor="role-user">Pilih pengguna (cari nama atau email)</label>
                  <div className="m-user-picker">
                    {selectedUser ? (
                      <div className="m-user-selected">
                        <div>
                          <strong>{selectedUser.name || selectedUser.email}</strong>
                          {selectedUser.name && selectedUser.email && (
                            <div className="m-small m-muted">{selectedUser.email}</div>
                          )}
                        </div>
                        <button type="button" className="m-btn m-btn-sm" onClick={() => setSelectedUser(null)}>Ganti</button>
                      </div>
                    ) : (
                      <>
                        <input
                          id="role-user"
                          type="search"
                          className="m-input"
                          value={userQuery}
                          onChange={e => setUserQuery(e.target.value)}
                          placeholder="Cari nama atau email pengguna…"
                          autoComplete="off"
                        />
                        <div className="m-user-list" role="listbox" aria-label="Daftar pengguna">
                          {userLoading ? (
                            <div className="m-small m-muted" style={{ padding: "8px 10px" }}>Mencari pengguna…</div>
                          ) : userResults.length === 0 ? (
                            <div className="m-small m-muted" style={{ padding: "8px 10px" }}>Tidak ada pengguna yang cocok.</div>
                          ) : (
                            userResults.map(u => (
                              <button
                                key={u.id}
                                type="button"
                                role="option"
                                aria-selected={false}
                                className="m-user-item"
                                onClick={() => setSelectedUser(u)}
                              >
                                <strong>{u.name || u.email}</strong>
                                {u.name && u.email && <span>{u.email}</span>}
                              </button>
                            ))
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="m-field">
                  <label htmlFor="role-name">Peran</label>
                  <select id="role-name" className="m-select" value={roleName} onChange={e => setRoleName(e.target.value)}>
                    {ROLE_OPTIONS.map(r => <option key={r}>{r}</option>)}
                  </select>
                </div>
                {VENDOR_ROLES.includes(roleName) && (
                  <div className="m-field">
                    <label htmlFor="role-vendor">Vendor (wajib untuk peran vendor)</label>
                    <select id="role-vendor" className="m-select" value={roleVendor} onChange={e => setRoleVendor(e.target.value)} required>
                      <option value="">— Pilih vendor —</option>
                      {vendors.map((v: any) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <button type="submit" className="m-btn m-btn-primary" disabled={busy === "rolegrant" || !selectedUser}>
                  {busy === "rolegrant" ? "Memberi…" : "Beri peran"}
                </button>
              </div>
              <span className="m-small m-muted">Peran admin hanya dapat diberikan oleh admin. Peran vendor wajib memilih vendor.</span>
            </form>
          ) : <Alert kind="info">Auditor tidak dapat mengubah peran.</Alert>}
          <div className="m-table-wrap">
            <table className="m-table">
              <thead><tr><th>Pengguna</th><th>Peran</th><th>Vendor</th><th>Dibuat</th><th /></tr></thead>
              <tbody>
                {roles.map((r: { id: string; user_id: string; role: string; vendor_id?: string | null; created_at?: string }) => {
                  const info = userDirectory[r.user_id]
                  const vendorName = r.vendor_id ? vendors.find((v: { id: string; name?: string }) => v.id === r.vendor_id)?.name : null
                  return (
                    <tr key={r.id}>
                      <td className="m-small">
                        {info ? (
                          <>
                            <strong>{info.name || info.email}</strong>
                            {info.name && info.email && <div className="m-muted">{info.email}</div>}
                          </>
                        ) : (
                          <span className="m-muted">Pengguna terdaftar</span>
                        )}
                      </td>
                      <td><span className="m-pill m-pill-lime">{r.role}</span></td>
                      <td className="m-small">{vendorName || "-"}</td>
                      <td className="m-small">{fmtDate(r.created_at)}</td>
                      <td>{isAdmin && (
                        <button type="button" className="m-btn m-btn-sm m-btn-danger" disabled={busy === "rev:" + r.id}
                          onClick={() => act({ action: "role_revoke", roleId: r.id }, "Peran dicabut.", "rev:" + r.id)}>Cabut</button>
                      )}</td>
                    </tr>
                  )
                })}
                {roles.length === 0 && <tr><td colSpan={5}><div className="m-empty">Belum ada peran tambahan.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "pelanggan" && (
        <BuyerTable buyers={buyers} />
      )}
      {tab === "pesanan" && (
        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Produksi</h2>
            <div role="group" aria-label="Tampilan produksi" style={{ display: "inline-flex", gap: 6 }}>
              {([["tahap", "Per tahap"], ["vendor", "Per vendor"]] as const).map(([key, label]) => (
                <button key={key} type="button" className={prodView === key ? "m-tab" : "m-btn"} aria-pressed={prodView === key} data-active={prodView === key ? "true" : "false"} onClick={() => setProdView(key)}>{label}</button>
              ))}
            </div>
            {prodView === "tahap" ? (
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
              {PRODUCTION_STAGES.map((stage) => {
                const items = orders.filter((o: any) => o.state === stage.state)
                return (
                  <div key={stage.state} style={{ background: "#1B1B1E", border: "1px solid #3A3A3E", borderRadius: 12, padding: 10, display: "flex", flexDirection: "column", gap: 8, minHeight: 120 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#9A99A1" }}>
                      <span>{stage.label}</span>
                      <span>{items.length}</span>
                    </div>
                    {items.length === 0 && <div className="m-small" style={{ color: "#9A99A1", padding: "6px 2px" }}>Kosong</div>}
                    {items.slice(0, 12).map((o: any) => (
                      <Link key={o.id} href={`/merch/orders/${o.id}`} style={{ display: "block", textDecoration: "none", color: "#F8F7F4", background: "#101010", border: "1px solid #3A3A3E", borderRadius: 10, padding: "8px 10px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: 700, fontSize: 14 }}>
                          <span>{o.invoice || String(o.id).slice(0, 8)}</span>
                          <span>{fmtIdr(o.total_idr)}</span>
                        </div>
                        <div className="m-small" style={{ color: "#9A99A1" }}>{o.kind || "Pesanan"}</div>
                      </Link>
                    ))}
                  </div>
                )
              })}
            </div>
            ) : (
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
                {[...vendors.map((v: any) => ({ key: v.id, label: v.name || "Vendor" })), { key: "_none", label: "Belum dibayar" }].map((col) => {
                  const items = orders.filter((o: any) => {
                    const pay = payouts.find((p: any) => p.order_id === o.id)
                    return col.key === "_none" ? !pay : pay?.vendor_id === col.key
                  })
                  return (
                    <div key={col.key} style={{ background: "#1B1B1E", border: "1px solid #3A3A3E", borderRadius: 12, padding: 10, display: "flex", flexDirection: "column", gap: 8, minHeight: 120 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#9A99A1" }}>
                        <span>{col.label}</span>
                        <span>{items.length}</span>
                      </div>
                      {items.length === 0 && <div className="m-small" style={{ color: "#9A99A1", padding: "6px 2px" }}>Kosong</div>}
                      {items.slice(0, 12).map((o: any) => (
                        <Link key={o.id} href={`/merch/orders/${o.id}`} style={{ display: "block", textDecoration: "none", color: "#F8F7F4", background: "#101010", border: "1px solid #3A3A3E", borderRadius: 10, padding: "8px 10px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: 700, fontSize: 14 }}>
                            <span>{o.invoice || String(o.id).slice(0, 8)}</span>
                            <span>{fmtIdr(o.total_idr)}</span>
                          </div>
                          <div className="m-small" style={{ color: "#9A99A1" }}>{STATE_LABEL_FOR_VIEW[o.state] || o.state}</div>
                        </Link>
                      ))}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Pesanan terbaru</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Pesanan</th><th>Jenis</th><th>Porsi</th><th>Total</th><th>Refund</th><th>Status</th><th>Invoice</th><th>Produksi</th><th /></tr></thead>
                <tbody>
                  {orders.map((o: any) => {
                    const op = parts.filter((p: any) => p.order_id === o.id)
                    const pk = packets.find((p: any) => p.order_id === o.id)
                    return (
                      <tr key={o.id}>
                        <td className="m-mono m-small">{o.id.slice(0, 8)}…</td>
                        <td>{o.kind}</td>
                        <td className="m-small">{op.map((p: any) => <div key={p.id}>{p.payer_label}: {fmtIdr(p.amount_idr)} <StatePill state={p.status} /></div>)}</td>
                        <td>{fmtIdr(o.total_idr)}</td>
                        <td>{Number(o.refunded_idr || 0) > 0 ? fmtIdr(o.refunded_idr) : "-"}</td>
                        <td><StatePill state={o.state} /></td>
                        <td className="m-small m-mono">{o.invoice || "-"}</td>
                        <td className="m-small">{pk ? (pk.blocked_reason ? <span className="m-pill m-pill-warn">tertahan</span> : <span className="m-pill m-pill-ok">lengkap</span>) : "-"}</td>
                        <td>
                          <div className="m-row" style={{ gap: 4 }}>
                            <Link href={`/merch/orders/${o.id}`} className="m-btn m-btn-sm">Detail</Link>
                            {isAdmin && o.state === "paid" && (
                              <button type="button" className="m-btn m-btn-sm" disabled={busy === `pkt:${o.id}`}
                                onClick={() => act({ action: "packet_regen", orderId: o.id }, "Data produksi diperbarui.", `pkt:${o.id}`)}>Perbarui data</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {orders.length === 0 && <tr><td colSpan={9}><div className="m-empty">Belum ada pesanan.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Payout vendor</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Pesanan</th><th>Vendor</th><th>Nominal</th><th>Status</th><th>Tahanan</th><th /></tr></thead>
                <tbody>
                  {payouts.map((p: any) => (
                    <tr key={p.id}>
                      <td className="m-small m-mono">#{String(p.order_id).slice(0, 8)} {orderMap.get(p.order_id) ? <StatePill state={orderMap.get(p.order_id).state} /> : null}</td>
                      <td className="m-small m-mono">{String(p.vendor_id).slice(0, 8)}…</td>
                      <td>{fmtIdr(p.amount_idr)}</td>
                      <td><StatePill state={p.status} /></td>
                      <td className="m-small">{p.hold_reason || "-"}</td>
                      <td>{isAdmin && p.status === "pending" && (
                        <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === "pay:" + p.id}
                          onClick={() => act({ action: "payout_pay", payoutId: p.id }, "Payout ditandai sudah dibayar.", "pay:" + p.id)}>Tandai dibayar</button>
                      )}</td>
                    </tr>
                  ))}
                  {payouts.length === 0 && <tr><td colSpan={6}><div className="m-empty">Belum ada payout.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Komisi &amp; royalti</h2>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Jenis</th><th>Penerima</th><th>Nominal</th><th>Status</th><th>Dibuat</th></tr></thead>
                <tbody>
                  {commissions.map((c: any) => (
                    <tr key={c.id}>
                      <td>{c.kind}</td>
                      <td className="m-small m-mono">{String(c.beneficiary_id).slice(0, 8)}…</td>
                      <td>{fmtIdr(c.amount_idr)}</td>
                      <td><StatePill state={c.status} /></td>
                      <td className="m-small">{fmtDate(c.created_at)}</td>
                    </tr>
                  ))}
                  {commissions.length === 0 && <tr><td colSpan={5}><div className="m-empty">Belum ada komisi.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="m-stack">
          <div className="m-card m-stack">
            <h2 className="m-h3" style={{ margin: 0 }}>Retensi data</h2>
            <p className="m-small m-muted" style={{ margin: 0 }}>Bersihkan catatan audit yang lebih tua dari jumlah hari tertentu. Hanya admin.</p>
            {isAdmin ? (
              <button type="button" className="m-btn m-btn-danger" disabled={busy === "purge"}
                onClick={() => { if (window.confirm("Jalankan retensi audit 90 hari?")) act({ action: "retention_purge", days: 90 }, "Retensi audit dijalankan.", "purge") }}>
                {busy === "purge" ? "Menjalankan…" : "Jalankan retensi 90 hari"}
              </button>
            ) : <Alert kind="info">Auditor tidak dapat menjalankan retensi.</Alert>}
          </div>
          <div className="m-card m-stack">
            <div className="m-panel-title" style={{ marginBottom: 0 }}>
              <h2 className="m-h3" style={{ margin: 0 }}>Jejak audit ({auditLog.length})</h2>
              <button type="button" className="m-btn m-btn-sm" onClick={() => setAuditOpen(v => !v)}>{auditOpen ? "Ringkas" : "Tampilkan semua"}</button>
            </div>
            <div className="m-table-wrap">
              <table className="m-table">
                <thead><tr><th>Waktu</th><th>Aktor</th><th>Peran</th><th>Aksi</th><th>Entitas</th><th>Detail</th></tr></thead>
                <tbody>
                  {(auditOpen ? auditLog : auditLog.slice(0, 25)).map((a: any) => (
                    <tr key={a.id}>
                      <td className="m-small">{fmtDate(a.created_at)}</td>
                      <td className="m-small m-mono">{String(a.actor_id || "-").slice(0, 8)}</td>
                      <td className="m-small">{a.actor_role}</td>
                      <td><span className="m-pill">{a.action}</span></td>
                      <td className="m-small">{a.entity_type} {a.entity_id ? `#${String(a.entity_id).slice(0, 8)}` : ""}</td>
                      <td className="m-small m-muted" style={{ maxWidth: 260, overflowWrap: "anywhere" }}>{a.detail ? JSON.stringify(a.detail).slice(0, 140) : "-"}</td>
                    </tr>
                  ))}
                  {auditLog.length === 0 && <tr><td colSpan={6}><div className="m-empty">Belum ada jejak audit.</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Satu komponen untuk semua halaman Merch admin; initialTab menentukan halaman dan isinya. */
export function MerchAdminView({ initialTab }: { initialTab?: Tab | "lainnya" }) {
  return (
    <AdminShell>
      <div className="merch-admin-dark">
        <MerchAdminConsole initialTab={initialTab} />
      </div>
    </AdminShell>
  )
}
