"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { PRODUCTS } from "@/lib/merch/catalog"
import {
  api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StatePill, fileToDataUrl,
} from "../_ui"

const QC_LABELS: Record<string, string> = {
  qty_size: "Jumlah & ukuran sesuai roster",
  name_number: "Nama & nomor punggung benar",
  logo_color_stitch: "Logo, warna & jahitan sesuai contoh desain",
}
const QC_KEYS = ["qty_size", "name_number", "logo_color_stitch"]
const NEXT_STEPS: Record<string, { to: string; label: string }[]> = {
  accepted: [{ to: "in_production", label: "Mulai produksi" }],
  in_production: [{ to: "qc", label: "Kirim ke QC" }],
  qc: [{ to: "qc_failed", label: "QC gagal" }, { to: "shipped", label: "Lulus & kirim" }],
  qc_failed: [{ to: "in_production", label: "Produksi ulang" }],
  shipped: [{ to: "delivered", label: "Tandai diterima" }],
}

function localInput(days = 7) {
  const d = new Date(Date.now() + days * 86400_000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function PartnerPage() {
  const { me, loading: meLoading } = useMe()
  const { notice, show } = useNotice()
  const [vendorId, setVendorId] = useState("")
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState("")
  const [tab, setTab] = useState<"layanan" | "kapasitas" | "penawaran" | "pesanan">("layanan")

  // vendor registration
  const [vSlug, setVSlug] = useState("")
  const [vName, setVName] = useState("")
  const [vCity, setVCity] = useState("")
  const [vEmail, setVEmail] = useState("")
  const [vCapacity, setVCapacity] = useState(50)
  const [vLead, setVLead] = useState(14)

  // service form
  const [sEdit, setSEdit] = useState("")
  const [sCategory, setSCategory] = useState("Bola")
  const [sSku, setSSku] = useState("")
  const [sUnit, setSUnit] = useState("")
  const [sMoq, setSMoq] = useState("12")
  const [sLead, setSLead] = useState("14")
  const [sFabric, setSFabric] = useState("Dryfit Milano")
  const [sColor, setSColor] = useState("sRGB")
  const [sBleed, setSBleed] = useState("3")
  const [sDpi, setSDpi] = useState("300")
  const [sFontOutlined, setSFontOutlined] = useState(true)
  const [sSample, setSSample] = useState(false)
  const [sQc, setSQc] = useState<string[]>([...QC_KEYS])

  // slot form
  const [slotService, setSlotService] = useState("")
  const [slotRemaining, setSlotRemaining] = useState("100")
  const [slotMoq, setSlotMoq] = useState("12")
  const [slotValid, setSlotValid] = useState(localInput(14))

  // offer form
  const [oProduct, setOProduct] = useState("Bola")
  const [oQty, setOQty] = useState("50")
  const [oUnit, setOUnit] = useState("")
  const [oLead, setOLead] = useState("14")
  const [oValid, setOValid] = useState(localInput(7))
  const [oNote, setONote] = useState("")

  // order ops
  const [carrier, setCarrier] = useState("JNE")
  const [tracking, setTracking] = useState("")
  const [qcState, setQcState] = useState<Record<string, Record<string, boolean>>>({})
  const [orderNote, setOrderNote] = useState("")

  const load = useCallback(async (vid = "") => {
    const r = await api(`/api/merch/partner${vid ? `?vendorId=${encodeURIComponent(vid)}` : ""}`)
    if (!r.ok) {
      if (r.status === 401) setData(null)
      else setError(r.data?.error || "Gagal memuat portal vendor")
    } else {
      setData(r.data)
      if (r.data.vendor?.id) setVendorId(r.data.vendor.id)
      if (!slotService && r.data.services?.[0]?.id) setSlotService(r.data.services[0].id)
    }
    setLoading(false)
  }, [slotService])

  useEffect(() => { if (!meLoading) load() }, [meLoading, load])

  const vendor = data?.vendor
  const services = data?.services || []
  const slots = data?.slots || []
  const offers = data?.offers || []
  const orders = data?.orders || []
  const fulfillments = data?.fulfillments || []
  const packets = data?.packets || []
  const qcAll = data?.qc || []
  const myRoles = data?.myRoles || []
  const canOps = !myRoles.includes("vendor_finance") || myRoles.length === 0
  const canFinance = myRoles.includes("vendor_finance")

  const fulfByOrder = useMemo(() => new Map<string, any>(fulfillments.map((f: any) => [f.order_id, f])), [fulfillments])
  const packetByOrder = useMemo(() => new Map<string, any>(packets.map((p: any) => [p.order_id, p])), [packets])

  async function act(body: Record<string, unknown>, okText: string, key = String(body.action || "act")) {
    setBusy(key); setError("")
    try {
      const r = await postJson("/api/merch/partner", body)
      if (!r.ok) { setError(r.data?.error || "Aksi vendor gagal"); return null }
      show("ok", okText)
      await load(vendorId)
      return r.data
    } finally { setBusy("") }
  }

  async function createVendor(e: React.FormEvent) {
    e.preventDefault()
    const r = await act({
      action: "vendor_create", slug: vSlug.trim().toLowerCase(), name: vName.trim(),
      city: vCity.trim(), contact_email: vEmail.trim(), capacity_per_day: vCapacity, lead_days: vLead,
    }, "Vendor terdaftar (status pending). Tambahkan layanan lalu ajukan verifikasi.", "vcreate")
    if (r) { setVSlug(""); setVName(""); setVendorId(r.vendor.id); await load(r.vendor.id) }
  }

  function startEditService(s: any) {
    setSEdit(s.id); setSCategory(s.category); setSSku(s.sku); setSUnit(String(s.unit_idr))
    setSMoq(String(s.moq)); setSLead(String(s.lead_days))
    const p = s.production_profile || {}
    setSFabric(p.fabric || ""); setSColor(p.color_profile || ""); setSBleed(String(p.bleed_mm ?? ""))
    setSDpi(String(p.dpi ?? "")); setSFontOutlined(!!p.font_outlined); setSSample(!!p.sample_approved)
    setSQc(Array.isArray(p.qc_checklist) ? p.qc_checklist : [])
  }

  function resetServiceForm() {
    setSEdit(""); setSCategory("Bola"); setSSku(""); setSUnit(""); setSMoq("12"); setSLead("14")
    setSFabric("Dryfit Milano"); setSColor("sRGB"); setSBleed("3"); setSDpi("300")
    setSFontOutlined(true); setSSample(false); setSQc([...QC_KEYS])
  }

  async function saveService(e: React.FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      action: sEdit ? "service_update" : "service_create",
      vendorId: vendorId, ...(sEdit ? { id: sEdit } : { active: true }),
      category: sCategory, sku: sSku.trim().toUpperCase(), unit_idr: Number(String(sUnit).replace(/[^0-9]/g, "")),
      moq: Number(sMoq || 1), lead_days: Number(sLead || 14), tiers: [],
      production_profile: {
        fabric: sFabric.trim(), color_profile: sColor.trim(),
        bleed_mm: Number(sBleed || 0), dpi: Number(sDpi || 0),
        font_outlined: sFontOutlined, sample_approved: sSample, qc_checklist: sQc,
      },
    }
    const r = await act(body, sEdit ? "Layanan diperbarui." : "Layanan ditambahkan.", "service")
    if (r) resetServiceForm()
  }

  async function createSlot(e: React.FormEvent) {
    e.preventDefault()
    const validIso = new Date(slotValid)
    const r = await act({
      action: "slot_create", vendorId: vendorId, serviceId: slotService,
      remaining: Number(slotRemaining), moq: Number(slotMoq), valid_until: validIso.toISOString(),
    }, "Slot kapasitas ditambahkan.", "slot")
    if (r) setSlotRemaining("100")
  }

  async function createOffer(e: React.FormEvent) {
    e.preventDefault()
    const r = await act({
      action: "offer_create", vendorId: vendorId, product: oProduct, qty: Number(oQty),
      unit_idr: Number(String(oUnit).replace(/[^0-9]/g, "")), lead_days: Number(oLead),
      valid_until: new Date(oValid).toISOString(), note: oNote.trim(),
    }, "Penawaran vendor dibuat.", "offer")
    if (r) { setOUnit(""); setONote("") }
  }

  async function uploadProof(orderId: string, file: File) {
    setBusy("proof:" + orderId); setError("")
    try {
      const dataUrl = await fileToDataUrl(file)
      const up = await postJson("/api/merch/assets", { data: dataUrl, filename: file.name || "contoh-desain", kind: "proof_image", licenseAttested: true })
      if (!up.ok) { setError(up.data?.error || "Gagal mengunggah contoh desain"); return }
      await act({ action: "proof_attach", vendorId, orderId, assetId: up.data.asset.id }, "Contoh desain terpasang. Pembeli sudah bisa menyetujuinya.", "proof:" + orderId)
    } finally { setBusy("") }
  }

  async function qcSubmit(orderId: string, key: string) {
    const passed = !!qcState[orderId]?.[key]
    await act({ action: "qc_set", vendorId, orderId, check_key: key, passed }, `QC ${QC_LABELS[key]} disimpan.`, `qc:${orderId}:${key}`)
  }

  async function advance(orderId: string, to: string) {
    await act({
      action: "advance", vendorId, orderId, to,
      carrier: to === "shipped" ? carrier.trim() : undefined,
      tracking: to === "shipped" ? tracking.trim() : undefined,
      note: orderNote.trim(),
    }, `Status produksi → ${to}.`, `adv:${orderId}`)
    if (to === "shipped") setTracking("")
  }

  if (meLoading || loading) return <div className="m-wrap"><div className="m-empty">Memuat portal vendor…</div></div>
  if (!me) return <div className="m-wrap m-wrap-narrow"><NeedLogin title="Masuk untuk membuka portal vendor" /></div>

  const isOwner = vendor && (vendor.owner_id === me.user.id || myRoles.includes("vendor_owner"))

  return (
    <div className="m-wrap">
      <div className="m-row-between" style={{ marginBottom: 14 }}>
        <div>
          <div className="m-kicker">Portal vendor partner</div>
          <h1 className="m-h2" style={{ margin: "6px 0 4px" }}>{vendor ? vendor.name : "Daftarkan vendor produksi"}</h1>
          <p className="m-small m-muted" style={{ margin: 0 }}>
            Kelola layanan &amp; profil produksi, kapasitas slot, penawaran, contoh desain, cek kualitas, dan pengiriman sampai diterima.
          </p>
        </div>
        <div className="m-btn-row">
          <Link href="/merch/my" className="m-btn">Akun saya</Link>
          {data?.vendors?.length > 1 && (
            <select className="m-select" style={{ width: "auto" }} value={vendorId} onChange={e => { setVendorId(e.target.value); load(e.target.value) }} aria-label="Pilih vendor">
              {data.vendors.map((v: any) => <option key={v.id} value={v.id}>{v.name} ({v.status})</option>)}
            </select>
          )}
        </div>
      </div>

      <NoticeView notice={notice} />
      {error && <div style={{ marginBottom: 12 }}><Alert kind="error">{error}</Alert></div>}

      {!vendor ? (
        <form className="m-card m-stack" onSubmit={createVendor} style={{ maxWidth: 640 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Daftar vendor baru</h2>
          <p className="m-small m-muted" style={{ margin: 0 }}>Vendor harus diverifikasi admin sebelum dapat menerima pesanan. Semua data produksi diisi jujur agar pesanan bisa segera diproses.</p>
          <div className="m-form-grid">
            <div className="m-field">
              <label htmlFor="v-slug">Slug vendor (3–48 huruf kecil/angka/-)</label>
              <input id="v-slug" className="m-input" required minLength={3} maxLength={48} value={vSlug} onChange={e => setVSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="konveksi-bandung" />
            </div>
            <div className="m-field">
              <label htmlFor="v-name">Nama vendor</label>
              <input id="v-name" className="m-input" required minLength={2} maxLength={120} value={vName} onChange={e => setVName(e.target.value)} />
            </div>
          </div>
          <div className="m-form-grid-3">
            <div className="m-field">
              <label htmlFor="v-city">Kota</label>
              <input id="v-city" className="m-input" maxLength={80} value={vCity} onChange={e => setVCity(e.target.value)} />
            </div>
            <div className="m-field">
              <label htmlFor="v-email">Email kontak</label>
              <input id="v-email" className="m-input" type="email" maxLength={120} value={vEmail} onChange={e => setVEmail(e.target.value)} />
            </div>
            <div className="m-field">
              <label htmlFor="v-cap">Kapasitas/hari (pcs)</label>
              <input id="v-cap" className="m-input" type="number" min={0} max={100000} value={vCapacity} onChange={e => setVCapacity(Number(e.target.value) || 0)} />
            </div>
          </div>
          <div className="m-field" style={{ maxWidth: 240 }}>
            <label htmlFor="v-lead">Estimasi produksi (hari, 1–120)</label>
            <input id="v-lead" className="m-input" type="number" min={1} max={120} value={vLead} onChange={e => setVLead(Math.max(1, Math.min(120, Number(e.target.value) || 1)))} />
          </div>
          <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "vcreate"}>{busy === "vcreate" ? "Mendaftarkan…" : "Daftarkan vendor"}</button></div>
        </form>
      ) : (
        <>
          <div className="m-card m-stack" style={{ marginBottom: 16 }}>
            <div className="m-row-between">
              <div className="m-row" style={{ gap: 8 }}>
                <StatePill state={vendor.status} />
                <span className="m-pill">Peran: {myRoles.length ? myRoles.join(", ") : "vendor"}</span>
                <span className="m-pill">Kapasitas {vendor.capacity_per_day}/hari</span>
                <span className="m-pill">Lead {vendor.lead_days} hari</span>
                {vendor.city && <span className="m-pill">{vendor.city}</span>}
                <span className="m-small m-muted m-mono">/{vendor.slug}</span>
              </div>
              {isOwner && vendor.status !== "verified" && (
                <button type="button" className="m-btn m-btn-primary" disabled={busy === "vsubmit"}
                  onClick={() => act({ action: "vendor_submit", vendorId }, "Vendor diajukan untuk verifikasi admin.", "vsubmit")}>
                  {busy === "vsubmit" ? "Mengajukan…" : vendor.status === "pending" ? "Ajukan ulang verifikasi" : "Ajukan verifikasi"}
                </button>
              )}
            </div>
            {vendor.status !== "verified" && (
              <Alert kind="info">
                {vendor.status === "pending" ? "Menunggu verifikasi admin. Layanan bisa disiapkan, namun penawaran pesanan baru aktif setelah vendor terverifikasi." : vendor.status === "rejected" || vendor.status === "suspended" ? "Vendor belum/tidak aktif. Hubungi admin Merch." : "Lengkapi layanan dengan profil produksi, lalu ajukan verifikasi."}
              </Alert>
            )}
          </div>

          <div className="m-tabs" role="tablist">
            {([["layanan", `Layanan (${services.length})`], ["kapasitas", `Kapasitas (${slots.length})`], ["penawaran", `Penawaran (${offers.length})`], ["pesanan", `Pesanan (${orders.length})`]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className="m-tab" data-active={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>

          {tab === "layanan" && (
            <div className="m-stack">
              {(canOps || isOwner) && (!canOps && !isOwner ? null : (
                <form className="m-card m-stack" onSubmit={saveService}>
                  <div className="m-panel-title" style={{ marginBottom: 0 }}>
                    <h2 className="m-h3" style={{ margin: 0 }}>{sEdit ? "Ubah layanan" : "Tambah layanan produksi"}</h2>
                    {sEdit && <button type="button" className="m-btn m-btn-sm" onClick={resetServiceForm}>Batal edit</button>}
                  </div>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="s-cat">Kategori</label>
                      <select id="s-cat" className="m-select" value={sCategory} onChange={e => setSCategory(e.target.value)}>
                        {PRODUCTS.map(p => <option key={p}>{p}</option>)}
                      </select>
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-sku">SKU (3–32)</label>
                      <input id="s-sku" className="m-input" required value={sSku} onChange={e => setSSku(e.target.value.toUpperCase())} placeholder="BOLA-DF-MILANO" />
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-unit">Harga satuan (Rp)</label>
                      <input id="s-unit" className="m-input" inputMode="numeric" required value={sUnit} onChange={e => setSUnit(e.target.value)} placeholder="95000" />
                    </div>
                  </div>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="s-moq">MOQ</label>
                      <input id="s-moq" className="m-input" type="number" min={1} max={10000} value={sMoq} onChange={e => setSMoq(e.target.value)} />
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-lead">Lead produksi (hari)</label>
                      <input id="s-lead" className="m-input" type="number" min={1} max={120} value={sLead} onChange={e => setSLead(e.target.value)} />
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-fabric">Bahan / fabrik</label>
                      <input id="s-fabric" className="m-input" value={sFabric} onChange={e => setSFabric(e.target.value)} placeholder="Dryfit Milano" />
                    </div>
                  </div>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="s-color">Profil warna</label>
                      <input id="s-color" className="m-input" value={sColor} onChange={e => setSColor(e.target.value)} placeholder="sRGB / CMYK" />
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-bleed">Bleed (mm, 0–50)</label>
                      <input id="s-bleed" className="m-input" type="number" min={0} max={50} value={sBleed} onChange={e => setSBleed(e.target.value)} />
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-dpi">DPI (0–2400)</label>
                      <input id="s-dpi" className="m-input" type="number" min={0} max={2400} value={sDpi} onChange={e => setSDpi(e.target.value)} />
                    </div>
                  </div>
                  <div className="m-row" style={{ gap: 16 }}>
                    <label className="m-check"><input type="checkbox" checked={sFontOutlined} onChange={e => setSFontOutlined(e.target.checked)} /> Font di-outline untuk cetak</label>
                    <label className="m-check"><input type="checkbox" checked={sSample} onChange={e => setSSample(e.target.checked)} /> Sampel produksi sudah disetujui</label>
                  </div>
                  <div>
                    <div className="m-label" style={{ marginBottom: 6 }}>Daftar cek kualitas yang dijalankan (wajib lengkap sebelum produksi)</div>
                    <div className="m-row" style={{ gap: 12 }}>
                      {QC_KEYS.map(k => (
                        <label key={k} className="m-check">
                          <input type="checkbox" checked={sQc.includes(k)} onChange={e => setSQc(sQc.includes(k) ? sQc.filter(x => x !== k) : [...sQc, k])} /> {QC_LABELS[k]}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "service"}>{busy === "service" ? "Menyimpan…" : sEdit ? "Simpan perubahan layanan" : "Tambah layanan"}</button></div>
                </form>
              ))}

              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Kategori</th><th>SKU</th><th>Harga</th><th>MOQ</th><th>Lead</th><th>Profil produksi</th><th>Aktif</th><th /></tr></thead>
                  <tbody>
                    {services.map((s: any) => {
                      const p = s.production_profile || {}
                      return (
                        <tr key={s.id}>
                          <td><strong>{s.category}</strong></td>
                          <td className="m-mono m-small">{s.sku}</td>
                          <td>{fmtIdr(s.unit_idr)}</td>
                          <td>{s.moq}</td>
                          <td>{s.lead_days} hr</td>
                          <td className="m-small">
                            {p.fabric || "-"} · {p.color_profile || "-"} · bleed {p.bleed_mm ?? "?"}mm · {p.dpi ?? "?"}dpi
                            <div className="m-row" style={{ gap: 4, marginTop: 4 }}>
                              {p.font_outlined && <span className="m-pill m-pill-ok">outline</span>}
                              {p.sample_approved && <span className="m-pill m-pill-ok">sampel OK</span>}
                              {(Array.isArray(p.qc_checklist) ? p.qc_checklist : []).length === 3 ? <span className="m-pill m-pill-ok">QC 3/3</span> : <span className="m-pill m-pill-warn">QC {Array.isArray(p.qc_checklist) ? p.qc_checklist.length : 0}/3</span>}
                            </div>
                          </td>
                          <td>{s.active ? <span className="m-pill m-pill-ok">Aktif</span> : <span className="m-pill">Nonaktif</span>}</td>
                          <td>
                            {canOps || isOwner ? (
                              <div className="m-row" style={{ gap: 6 }}>
                                <button type="button" className="m-btn m-btn-sm" onClick={() => startEditService(s)}>Edit</button>
                                <button type="button" className="m-btn m-btn-sm" disabled={busy === "toggle:" + s.id}
                                  onClick={() => act({ action: "service_toggle", vendorId, id: s.id }, `Layanan ${s.active ? "dinonaktifkan" : "diaktifkan"}.`, "toggle:" + s.id)}>
                                  {s.active ? "Matikan" : "Aktifkan"}
                                </button>
                              </div>
                            ) : <span className="m-small m-muted">Hanya lihat</span>}
                          </td>
                        </tr>
                      )
                    })}
                    {services.length === 0 && <tr><td colSpan={8}><div className="m-empty">Belum ada layanan. Tambahkan satu agar bisa diajukan verifikasi.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "kapasitas" && (
            <div className="m-stack">
              {services.length > 0 && (canOps || isOwner) && (
                <form className="m-card m-stack" onSubmit={createSlot}>
                  <h2 className="m-h3" style={{ margin: 0 }}>Tambah slot kapasitas</h2>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <label htmlFor="sl-svc">Layanan</label>
                      <select id="sl-svc" className="m-select" value={slotService} onChange={e => setSlotService(e.target.value)}>
                        {services.map((s: any) => <option key={s.id} value={s.id}>{s.category} · {s.sku} · {fmtIdr(s.unit_idr)}</option>)}
                      </select>
                    </div>
                    <div className="m-field">
                      <label htmlFor="sl-rem">Sisa kapasitas (pcs)</label>
                      <input id="sl-rem" className="m-input" type="number" min={0} max={1000000} value={slotRemaining} onChange={e => setSlotRemaining(e.target.value)} />
                    </div>
                  </div>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="sl-moq">MOQ slot</label>
                      <input id="sl-moq" className="m-input" type="number" min={1} max={10000} value={slotMoq} onChange={e => setSlotMoq(e.target.value)} />
                    </div>
                    <div className="m-field">
                      <label htmlFor="sl-valid">Berlaku sampai</label>
                      <input id="sl-valid" className="m-input" type="datetime-local" min={localInput(0)} value={slotValid} onChange={e => setSlotValid(e.target.value)} required />
                    </div>
                  </div>
                  <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "slot"}>{busy === "slot" ? "Menambah…" : "Tambah slot"}</button></div>
                </form>
              )}
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Layanan / SKU</th><th>Harga</th><th>Sisa</th><th>MOQ</th><th>Berlaku s/d</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {slots.map((s: any) => {
                      const svc = services.find((x: any) => x.id === s.service_id)
                      const expired = new Date(s.valid_until).getTime() <= Date.now()
                      return (
                        <tr key={s.id}>
                          <td>{svc?.category || "-"} <span className="m-mono m-small">{s.sku}</span></td>
                          <td>{fmtIdr(s.unit_idr)}</td>
                          <td>{s.remaining}</td>
                          <td>{s.moq}</td>
                          <td>{fmtDate(s.valid_until)} {expired && <span className="m-pill m-pill-danger">kedaluwarsa</span>}</td>
                          <td>{s.active ? <span className="m-pill m-pill-ok">Aktif</span> : <span className="m-pill">Nonaktif</span>}</td>
                          <td>
                            {(canOps || isOwner) && (
                              <button type="button" className="m-btn m-btn-sm" disabled={busy === "slot:" + s.id}
                                onClick={() => act({ action: "slot_toggle", vendorId, id: s.id }, `Slot ${s.active ? "dinonaktifkan" : "diaktifkan"}.`, "slot:" + s.id)}>
                                {s.active ? "Matikan" : "Aktifkan"}
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {slots.length === 0 && <tr><td colSpan={7}><div className="m-empty">Belum ada slot kapasitas. Tanpa slot aktif, pelanggan tidak bisa memesan.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "penawaran" && (
            <div className="m-stack">
              {(canOps || isOwner) && (
                <form className="m-card m-stack" onSubmit={createOffer}>
                  <h2 className="m-h3" style={{ margin: 0 }}>Buat penawaran vendor</h2>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="o-prod">Kategori</label>
                      <select id="o-prod" className="m-select" value={oProduct} onChange={e => setOProduct(e.target.value)}>
                        {PRODUCTS.map(p => <option key={p}>{p}</option>)}
                      </select>
                    </div>
                    <div className="m-field">
                      <label htmlFor="o-qty">Jumlah (pcs)</label>
                      <input id="o-qty" className="m-input" type="number" min={1} max={10000} value={oQty} onChange={e => setOQty(e.target.value)} />
                    </div>
                    <div className="m-field">
                      <label htmlFor="o-unit">Harga satuan (Rp)</label>
                      <input id="o-unit" className="m-input" inputMode="numeric" required value={oUnit} onChange={e => setOUnit(e.target.value)} />
                    </div>
                  </div>
                  <div className="m-form-grid-3">
                    <div className="m-field">
                      <label htmlFor="o-lead">Lead (hari)</label>
                      <input id="o-lead" className="m-input" type="number" min={1} max={120} value={oLead} onChange={e => setOLead(e.target.value)} />
                    </div>
                    <div className="m-field">
                      <label htmlFor="o-valid">Berlaku sampai</label>
                      <input id="o-valid" className="m-input" type="datetime-local" min={localInput(0)} value={oValid} onChange={e => setOValid(e.target.value)} required />
                    </div>
                    <div className="m-field">
                      <label htmlFor="o-note">Catatan</label>
                      <input id="o-note" className="m-input" maxLength={300} value={oNote} onChange={e => setONote(e.target.value)} />
                    </div>
                  </div>
                  <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "offer"}>{busy === "offer" ? "Membuat…" : "Buat penawaran"}</button></div>
                </form>
              )}
              <div className="m-table-wrap">
                <table className="m-table">
                  <thead><tr><th>Kategori</th><th>Qty</th><th>Harga</th><th>Lead</th><th>Berlaku</th><th>Status</th><th>Catatan</th><th /></tr></thead>
                  <tbody>
                    {offers.map((o: any) => (
                      <tr key={o.id}>
                        <td>{o.product}</td><td>{o.qty}</td><td>{fmtIdr(o.unit_idr)}</td><td>{o.lead_days} hr</td>
                        <td>{fmtDate(o.valid_until)}</td><td><StatePill state={o.status} /></td><td className="m-small">{o.note || "-"}</td>
                        <td>{o.status === "open" && (canOps || isOwner) && (
                          <div className="m-row" style={{ gap: 4 }}>
                            <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === "oacc:" + o.id}
                              onClick={() => act({ action: "offer_status", vendorId, id: o.id, status: "accepted" }, "Penawaran diterima.", "oacc:" + o.id)}>Terima</button>
                            <button type="button" className="m-btn m-btn-sm" disabled={busy === "owd:" + o.id}
                              onClick={() => act({ action: "offer_status", vendorId, id: o.id, status: "withdrawn" }, "Penawaran ditarik.", "owd:" + o.id)}>Tarik</button>
                          </div>
                        )}</td>
                      </tr>
                    ))}
                    {offers.length === 0 && <tr><td colSpan={8}><div className="m-empty">Belum ada penawaran vendor.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "pesanan" && (
            <div className="m-stack">
              {orders.length === 0 && <div className="m-empty">Belum ada pesanan yang ditugaskan ke vendor ini.</div>}
              {orders.map((o: any) => {
                const f = fulfByOrder.get(o.id) || {}
                const state = f.production_state || "-"
                const steps = NEXT_STEPS[state] || []
                const checks = qcAll.filter((q: any) => q.order_id === o.id)
                const packet = packetByOrder.get(o.id)
                const buyerApproved = !!f.proof_approved_at
                const snapshot = o.snapshot || {}
                return (
                  <div key={o.id} className="m-card m-stack">
                    <div className="m-panel-title" style={{ marginBottom: 0 }}>
                      <div>
                        <h2 className="m-h3" style={{ margin: 0 }}>Pesanan #{o.id.slice(0, 8)}</h2>
                        <span className="m-small m-muted">{o.kind} · {fmtIdr(o.total_idr)} · dibuat {fmtDate(o.created_at)} · bayar {o.paid_at ? fmtDate(o.paid_at) : "belum"}</span>
                      </div>
                      <div className="m-row" style={{ gap: 6 }}>
                        <StatePill state={o.state} />
                        <StatePill state={state} />
                        {packet && (packet.blocked_reason ? <span className="m-pill m-pill-warn">Data produksi tertahan</span> : <span className="m-pill m-pill-ok">Data produksi siap</span>)}
                      </div>
                    </div>

                    <div className="m-row" style={{ gap: 8 }}>
                      <span className="m-pill">{snapshot?.design?.product || "Produk"} · {snapshot?.qty || 0} pcs</span>
                      <span className="m-pill">Contoh desain {buyerApproved ? `disetujui ${fmtDate(f.proof_approved_at)}` : "menunggu persetujuan pembeli"}</span>
                      {f.carrier && <span className="m-pill">{f.carrier} {f.tracking_no || ""}</span>}
                      {packet && <Link href={`/api/merch/orders/${o.id}/packet`} className="m-btn m-btn-sm" target="_blank" rel="noreferrer">Lihat rincian</Link>}
                    </div>
                    {packet?.blocked_reason && <Alert kind="info">Data produksi tertahan: {packet.blocked_reason}. Lengkapi data layanan dan cek kualitas, lalu perbarui data produksi.</Alert>}

                    {o.state !== "paid" && <Alert kind="info">Pesanan belum lunas penuh. Produksi tidak dapat dimulai sampai pembayaran lunas.</Alert>}

                    {(canOps || isOwner) && (
                      <div className="m-form-grid">
                        <div className="m-field">
                          <div className="m-label">Unggah contoh desain dari pembuat (PNG/JPEG/WebP)</div>
                          <div className="m-row">
                            <label className="m-btn m-btn-sm" htmlFor={`proof-${o.id}`}>{busy === "proof:" + o.id ? "Mengunggah…" : "Pilih foto contoh desain"}</label>
                            <input id={`proof-${o.id}`} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }}
                              onChange={e => { const file = e.target.files?.[0]; if (file) uploadProof(o.id, file) }} />
                            <button type="button" className="m-btn m-btn-sm" disabled={busy === "pkt:" + o.id}
                              onClick={() => act({ action: "production_packet", vendorId, orderId: o.id }, "Data produksi diperbarui.", "pkt:" + o.id)}>
                              {busy === "pkt:" + o.id ? "Memperbarui…" : "Perbarui data produksi"}
                            </button>
                          </div>
                        </div>
                        <div className="m-field">
                          <label htmlFor={`note-${o.id}`}>Catatan tahap</label>
                          <input id={`note-${o.id}`} className="m-input" maxLength={300} value={orderNote} onChange={e => setOrderNote(e.target.value)} placeholder="Opsional" />
                        </div>
                      </div>
                    )}

                    {state === "qc" && (
                      <div>
                        <div className="m-label" style={{ marginBottom: 6 }}>Checklist QC (3/3 harus lulus sebelum kirim)</div>
                        <div className="m-stack" style={{ gap: 8 }}>
                          {QC_KEYS.map(k => {
                            const row = checks.find((c: any) => c.check_key === k)
                            const val = qcState[o.id]?.[k] ?? !!row?.passed
                            return (
                              <div key={k} className="m-row-between m-card m-card-soft" style={{ padding: 10 }}>
                                <span className="m-small">{QC_LABELS[k]} {row && <span className={`m-pill ${row.passed ? "m-pill-ok" : "m-pill-danger"}`}>{row.passed ? "lulus" : "gagal"}</span>}</span>
                                <div className="m-row" style={{ gap: 8 }}>
                                  <label className="m-check" style={{ margin: 0 }}>
                                    <input type="checkbox" checked={val} onChange={e => setQcState(s => ({ ...s, [o.id]: { ...(s[o.id] || {}), [k]: e.target.checked } }))} /> Lulus
                                  </label>
                                  <button type="button" className="m-btn m-btn-sm m-btn-primary" disabled={busy === `qc:${o.id}:${k}`}
                                    onClick={() => qcSubmit(o.id, k)}>Simpan</button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {(canOps || isOwner) && steps.length > 0 && state !== "qc_failed" && (
                      <div className="m-row" style={{ gap: 8 }}>
                        {state === "qc" && steps.some(s => s.to === "shipped") && (
                          <>
                            <div className="m-field" style={{ maxWidth: 140 }}>
                              <label htmlFor={`car-${o.id}`}>Kurir</label>
                              <input id={`car-${o.id}`} className="m-input" value={carrier} onChange={e => setCarrier(e.target.value)} />
                            </div>
                            <div className="m-field" style={{ maxWidth: 200 }}>
                              <label htmlFor={`trk-${o.id}`}>No. resi</label>
                              <input id={`trk-${o.id}`} className="m-input" value={tracking} onChange={e => setTracking(e.target.value)} />
                            </div>
                          </>
                        )}
                        {steps.map(s => (
                          <button key={s.to} type="button" className={`m-btn ${s.to === "qc_failed" ? "m-btn-danger" : "m-btn-primary"}`}
                            disabled={busy === `adv:${o.id}` || (s.to === "shipped" && (!carrier.trim() || !tracking.trim())) || (s.to === "in_production" && !buyerApproved)}
                            onClick={() => advance(o.id, s.to)}>
                            {busy === `adv:${o.id}` ? "Memproses…" : s.label}
                          </button>
                        ))}
                        {state === "accepted" && !buyerApproved && <span className="m-small m-muted">Menunggu pembeli menyetujui contoh desain sebelum mulai produksi.</span>}
                      </div>
                    )}
                    {state === "qc_failed" && (
                      <Alert kind="error">Cek kualitas belum lulus. Perbaiki hasil produksi lalu mulai produksi ulang setelah contoh desain disetujui.</Alert>
                    )}
                    {state === "qc_failed" && (canOps || isOwner) && (
                      <div>
                        <button type="button" className="m-btn m-btn-primary" disabled={busy === `adv:${o.id}` || !buyerApproved}
                          onClick={() => advance(o.id, "in_production")}>Produksi ulang</button>
                      </div>
                    )}
                    {state === "shipped" && steps.map(s => (
                      <div key={s.to}>
                        <button type="button" className="m-btn m-btn-primary" disabled={busy === `adv:${o.id}` || !(canOps || isOwner || canFinance)}
                          onClick={() => advance(o.id, s.to)}>{busy === `adv:${o.id}` ? "Memproses…" : s.label}</button>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
