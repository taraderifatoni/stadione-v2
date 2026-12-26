"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { MOTIF_NAMES, PRODUCTS } from "@/lib/merch/catalog"
import { PROVINCES, REGENCIES } from "@/lib/indonesia-regions"
import PayoutForm from "@/components/partner/PayoutForm"
import { OrderChat } from "../_order-chat"
import { DecisionCard, DelayNotice, NegotiationInbox, PartnerPrices, PartnerReprints, ScheduleSettings } from "./_partner-flow-ui"
import { buildVendorChecklist } from "@/lib/partner/checklist"
import { roundToStep, sanitizeSlug, slugify, suggestSku } from "@/lib/merch/form-helpers"
import {
  api, postJson, fmtIdr, fmtDate, Alert, NoticeView, useNotice, useMe, NeedLogin, StatePill, Stepper, fileToDataUrl,
} from "../_ui"

const FABRIC_OPTIONS = [
  "Dryfit Milano", "Dryfit Benzema", "Dryfit Brazil", "Dryfit Waffle",
  "Cotton Combed 24s", "Cotton Combed 30s", "Fleece Premium", "Kanvas Tebal",
]
const COLOR_PROFILES = ["sRGB", "CMYK", "Pantone"]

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
  const [vName, setVName] = useState("")
  const [vCustomSlug, setVCustomSlug] = useState("")
  const [vSlugEdited, setVSlugEdited] = useState(false)
  const [vEditingSlug, setVEditingSlug] = useState(false)
  const [vProvince, setVProvince] = useState("")
  const [vCity, setVCity] = useState("")
  const [vEmail, setVEmail] = useState("")
  const [vCapacity, setVCapacity] = useState(100)
  const [vLead, setVLead] = useState(14)

  const vSlug = vSlugEdited ? vCustomSlug : slugify(vName)
  const provinceCities = vProvince ? (REGENCIES[vProvince] || []) : []

  // service form
  const [sEdit, setSEdit] = useState("")
  const [sCategory, setSCategory] = useState("Bola")
  const [sMotif, setSMotif] = useState<string>(MOTIF_NAMES[0])
  const [sSku, setSSku] = useState(() => suggestSku("Bola", MOTIF_NAMES[0]))
  const [sSkuManual, setSSkuManual] = useState(false)
  const [sUnit, setSUnit] = useState(95000)
  const [sMoq, setSMoq] = useState(12)
  const [sLead, setSLead] = useState(14)
  const [sFabric, setSFabric] = useState("Dryfit Milano")
  const [sColor, setSColor] = useState("sRGB")
  const [sBleed, setSBleed] = useState(3)
  const [sDpi, setSDpi] = useState(300)
  const [sFontOutlined, setSFontOutlined] = useState(true)
  const [sSample, setSSample] = useState(false)
  const [sQc, setSQc] = useState<string[]>([...QC_KEYS])

  const suggestedSku = suggestSku(sCategory, sMotif)

  // slot form
  const [slotService, setSlotService] = useState("")
  const [slotRemaining, setSlotRemaining] = useState(100)
  const [slotMoq, setSlotMoq] = useState(12)
  const [slotValid, setSlotValid] = useState(localInput(14))

  // offer form
  const [oProduct, setOProduct] = useState("Bola")
  const [oQty, setOQty] = useState(50)
  const [oUnit, setOUnit] = useState(95000)
  const [oLead, setOLead] = useState(14)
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
    if (vSlug.length < 3) {
      setError("Alamat vendor minimal 3 karakter. Lengkapi nama vendor atau ubah alamat.")
      return
    }
    const r = await act({
      action: "vendor_create", slug: vSlug, name: vName.trim(),
      city: vCity.trim(), contact_email: vEmail.trim(), capacity_per_day: vCapacity, lead_days: vLead,
    }, "Vendor terdaftar (status pending). Tambahkan layanan lalu ajukan verifikasi.", "vcreate")
    if (r) {
      setVName(""); setVCustomSlug(""); setVSlugEdited(false); setVEditingSlug(false)
      setVendorId(r.vendor.id); await load(r.vendor.id)
    }
  }

  function startEditService(s: any) {
    setSEdit(s.id); setSCategory(s.category); setSSku(s.sku); setSSkuManual(true)
    setSUnit(roundToStep(Number(s.unit_idr) || 95000, 1000, 1000, 100_000_000))
    setSMoq(Math.max(1, Math.min(10000, Number(s.moq) || 12)))
    setSLead(Math.max(1, Math.min(120, Number(s.lead_days) || 14)))
    const p = s.production_profile || {}
    setSFabric(p.fabric || "Dryfit Milano"); setSColor(p.color_profile || "sRGB")
    setSBleed(Math.max(0, Math.min(50, Number(p.bleed_mm ?? 3))))
    setSDpi(Math.max(0, Math.min(2400, Number(p.dpi ?? 300))))
    setSFontOutlined(!!p.font_outlined); setSSample(!!p.sample_approved)
    setSQc(Array.isArray(p.qc_checklist) ? p.qc_checklist : [])
  }

  function resetServiceForm() {
    setSEdit(""); setSCategory("Bola"); setSMotif(MOTIF_NAMES[0])
    setSSku(suggestSku("Bola", MOTIF_NAMES[0])); setSSkuManual(false)
    setSUnit(95000); setSMoq(12); setSLead(14)
    setSFabric("Dryfit Milano"); setSColor("sRGB"); setSBleed(3); setSDpi(300)
    setSFontOutlined(true); setSSample(false); setSQc([...QC_KEYS])
  }

  function onCategoryChange(cat: string) {
    setSCategory(cat)
    if (!sSkuManual) setSSku(suggestSku(cat, sMotif))
  }

  function onMotifChange(motif: string) {
    setSMotif(motif)
    if (!sSkuManual) setSSku(suggestSku(sCategory, motif))
  }

  async function saveService(e: React.FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      action: sEdit ? "service_update" : "service_create",
      vendorId: vendorId, ...(sEdit ? { id: sEdit } : { active: true }),
      category: sCategory, sku: sSku.trim().toUpperCase(), unit_idr: sUnit,
      moq: sMoq, lead_days: sLead, tiers: [],
      production_profile: {
        fabric: sFabric.trim(), color_profile: sColor.trim(),
        bleed_mm: sBleed, dpi: sDpi,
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
      remaining: slotRemaining, moq: slotMoq, valid_until: validIso.toISOString(),
    }, "Slot kapasitas ditambahkan.", "slot")
    if (r) setSlotRemaining(100)
  }

  async function createOffer(e: React.FormEvent) {
    e.preventDefault()
    const r = await act({
      action: "offer_create", vendorId: vendorId, product: oProduct, qty: oQty,
      unit_idr: oUnit, lead_days: oLead,
      valid_until: new Date(oValid).toISOString(), note: oNote.trim(),
    }, "Penawaran vendor dibuat.", "offer")
    if (r) { setOUnit(95000); setONote("") }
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
          <Link href="/merch/partner/bantuan" className="m-btn">Bantuan pelanggan</Link>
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
        <form className="m-card m-stack" onSubmit={createVendor} style={{ maxWidth: 680 }}>
          <h2 className="m-h3" style={{ margin: 0 }}>Daftar vendor baru</h2>
          <p className="m-small m-muted" style={{ margin: 0 }}>Vendor diverifikasi admin sebelum menerima pesanan. Lengkapi data produksi agar pesanan cepat diproses.</p>
          <div className="m-field">
            <label htmlFor="v-name">Nama vendor</label>
            <input id="v-name" className="m-input" required minLength={2} maxLength={120} value={vName} onChange={e => setVName(e.target.value)} placeholder="Contoh: Konveksi Sport Bandung" />
          </div>
          <div className="m-field">
            <div className="m-label">Alamat vendor (otomatis dari nama)</div>
            <div className="m-slug-preview">
              <span className="m-slug-url m-mono">
                /vendor/<strong>{vSlug || "nama-vendor"}</strong>
              </span>
              <div className="m-row" style={{ gap: 6 }}>
                {vSlugEdited && (
                  <button type="button" className="m-btn m-btn-sm" onClick={() => { setVSlugEdited(false); setVCustomSlug("") }}>
                    Pakai otomatis
                  </button>
                )}
                <button type="button" className="m-btn m-btn-sm" onClick={() => setVEditingSlug(v => !v)}>
                  {vEditingSlug ? "Selesai" : "Ubah alamat"}
                </button>
              </div>
            </div>
            {vEditingSlug && (
              <input
                id="v-slug"
                className="m-input"
                minLength={3}
                maxLength={48}
                value={vSlug}
                onChange={e => { setVSlugEdited(true); setVCustomSlug(sanitizeSlug(e.target.value)) }}
                placeholder="konveksi-bandung"
              />
            )}
          </div>
          <div className="m-form-grid">
            <div className="m-field">
              <label htmlFor="v-province">Provinsi</label>
              <select
                id="v-province"
                className="m-select"
                value={vProvince}
                onChange={e => { setVProvince(e.target.value); setVCity("") }}
              >
                <option value="">Semua provinsi</option>
                {PROVINCES.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
              </select>
            </div>
            <div className="m-field">
              <label htmlFor="v-city">Kota / Kabupaten</label>
              <select id="v-city" className="m-select" value={vCity} onChange={e => setVCity(e.target.value)}>
                <option value="">— Pilih kota / kabupaten —</option>
                {vProvince ? (
                  provinceCities.map(c => <option key={c} value={c}>{c}</option>)
                ) : (
                  PROVINCES.map(p => (
                    <optgroup key={p.code} label={p.name}>
                      {(REGENCIES[p.code] || []).map(c => <option key={`${p.code}-${c}`} value={c}>{c}</option>)}
                    </optgroup>
                  ))
                )}
              </select>
            </div>
          </div>
          <div className="m-field">
            <label htmlFor="v-email">Email kontak</label>
            <input id="v-email" className="m-input" type="email" maxLength={120} value={vEmail} onChange={e => setVEmail(e.target.value)} placeholder="halo@konveksi.id" />
          </div>
          <div className="m-field">
            <div className="m-label">Kapasitas produksi per hari</div>
            <Stepper
              id="v-cap"
              value={vCapacity}
              onChange={setVCapacity}
              min={0}
              max={100000}
              step={50}
              format={n => `${n.toLocaleString("id-ID")} pcs/hari`}
              ariaLabel="Kapasitas per hari"
              chips={[
                { value: 100, label: "100" },
                { value: 500, label: "500" },
                { value: 1000, label: "1.000" },
                { value: 5000, label: "5.000" },
                { value: 10000, label: "10.000+", active: vCapacity >= 10000 },
              ]}
            />
          </div>
          <div className="m-field">
            <div className="m-label">Estimasi produksi (hari)</div>
            <Stepper
              id="v-lead"
              value={vLead}
              onChange={setVLead}
              min={1}
              max={120}
              step={1}
              format={n => `${n} hari`}
              ariaLabel="Estimasi produksi"
              chips={[7, 14, 21, 30].map(d => ({ value: d, label: `${d} hari` }))}
            />
          </div>
          <div><button type="submit" className="m-btn m-btn-primary" disabled={busy === "vcreate" || vSlug.length < 3}>{busy === "vcreate" ? "Mendaftarkan…" : "Daftarkan vendor"}</button></div>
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
            {(() => {
              const prog = buildVendorChecklist({ status: vendor.status, serviceCount: services.length, slotCount: slots.length, orderCount: orders.length, hasPayout: !!vendor.payout_bank_masked })
              if (prog.complete) return null
              const tabOf: Record<string, "layanan" | "kapasitas" | "penawaran"> = { service: "layanan", capacity: "kapasitas", first: "penawaran" }
              return (
                <div className="m-stack" aria-label="Langkah awal vendor">
                  <div className="m-row-between">
                    <strong>Langkah awal</strong>
                    <span className="m-small m-muted">{prog.doneCount} dari {prog.total} selesai</span>
                  </div>
                  <div role="progressbar" aria-valuenow={prog.percent} aria-valuemin={0} aria-valuemax={100} style={{ height: 6, borderRadius: 3, background: "rgba(128,128,128,.2)", overflow: "hidden" }}>
                    <div style={{ width: `${prog.percent}%`, height: "100%", background: "currentColor", opacity: 0.8 }} />
                  </div>
                  <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
                    {prog.steps.map(st => (
                      <li key={st.key} style={{ display: "flex", gap: 8, opacity: st.done ? 0.6 : 1 }}>
                        <span aria-hidden>{st.done ? "✓" : "○"}</span>
                        <span>
                          <span style={{ fontWeight: 600, textDecoration: st.done ? "line-through" : "none" }}>{st.title}</span>
                          {!st.done && <span className="m-small m-muted" style={{ display: "block" }}>{st.hint}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {prog.next && tabOf[prog.next.key] && (
                    <div><button type="button" className="m-btn m-btn-primary" onClick={() => setTab(tabOf[prog.next!.key])}>{prog.next.cta}</button></div>
                  )}
                </div>
              )
            })()}
            {(vendor.status === "rejected" || vendor.status === "suspended") && (
              <Alert kind="info">
                {vendor.status === "pending" ? "Menunggu verifikasi admin. Layanan bisa disiapkan, namun penawaran pesanan baru aktif setelah vendor terverifikasi." : vendor.status === "rejected" || vendor.status === "suspended" ? "Vendor belum/tidak aktif. Hubungi admin Merch." : "Lengkapi layanan dengan profil produksi, lalu ajukan verifikasi."}
              </Alert>
            )}
          </div>

          {isOwner && <div style={{ marginBottom: 16 }}><PayoutForm kind="vendor" refId={vendor.id} theme="merch" onSaved={() => load(vendorId)} /></div>}

          <div className="m-tabs" role="tablist">
            {([["layanan", `Layanan (${services.length})`], ["kapasitas", `Kapasitas (${slots.length})`], ["penawaran", `Penawaran (${offers.length})`], ["pesanan", `Pesanan (${orders.length})`]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className="m-tab" data-active={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>

          {tab === "layanan" && vendor && (isOwner || canOps) && (
            <>
              <PartnerReprints reprints={data?.reprints || []} vendorId={vendorId} act={act} busy={busy} />
              <PartnerPrices services={services} prices={data?.partnerPrices || []} markupPct={Number(data?.markupPct ?? 15)} refPrices={data?.refPrices || {}} vendorId={vendorId} act={act} busy={busy} />
              <ScheduleSettings vendor={vendor} services={services} vendorId={vendorId} act={act} busy={busy} />
            </>
          )}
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
                      <select id="s-cat" className="m-select" value={sCategory} onChange={e => onCategoryChange(e.target.value)}>
                        {PRODUCTS.map(p => <option key={p}>{p}</option>)}
                      </select>
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-motif">Motif acuan</label>
                      <select id="s-motif" className="m-select" value={sMotif} onChange={e => onMotifChange(e.target.value)}>
                        {MOTIF_NAMES.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-sku">SKU (disarankan otomatis, bisa diubah)</label>
                      <input
                        id="s-sku"
                        className="m-input"
                        required
                        value={sSku}
                        onChange={e => { setSSkuManual(true); setSSku(e.target.value.toUpperCase()) }}
                        placeholder={suggestedSku}
                      />
                      {sSku !== suggestedSku && (
                        <button
                          type="button"
                          className="m-btn m-btn-sm"
                          style={{ alignSelf: "flex-start" }}
                          onClick={() => { setSSkuManual(false); setSSku(suggestedSku) }}
                        >
                          Pakai saran: {suggestedSku}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="m-field">
                    <div className="m-label">Harga satuan (kelipatan Rp 1.000)</div>
                    <Stepper
                      id="s-unit"
                      value={sUnit}
                      onChange={setSUnit}
                      min={1000}
                      max={100_000_000}
                      step={1000}
                      format={fmtIdr}
                      ariaLabel="Harga satuan layanan"
                      chips={[49000, 65000, 89000, 95000, 119000, 159000].map(v => ({ value: v, label: fmtIdr(v) }))}
                    />
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <div className="m-label">Minimal pesanan (MOQ)</div>
                      <Stepper
                        id="s-moq"
                        value={sMoq}
                        onChange={setSMoq}
                        min={1}
                        max={10000}
                        step={1}
                        format={n => `${n} pcs`}
                        ariaLabel="MOQ layanan"
                        chips={[1, 12, 24, 50].map(v => ({ value: v, label: `${v} pcs` }))}
                      />
                    </div>
                    <div className="m-field">
                      <div className="m-label">Lead produksi (hari)</div>
                      <Stepper
                        id="s-lead"
                        value={sLead}
                        onChange={setSLead}
                        min={1}
                        max={120}
                        step={1}
                        format={n => `${n} hari`}
                        ariaLabel="Lead produksi layanan"
                        chips={[7, 14, 21, 30].map(d => ({ value: d, label: `${d} hari` }))}
                      />
                    </div>
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <label htmlFor="s-fabric">Bahan / fabrik</label>
                      <select
                        id="s-fabric"
                        className="m-select"
                        value={FABRIC_OPTIONS.includes(sFabric) ? sFabric : "__custom"}
                        onChange={e => setSFabric(e.target.value === "__custom" ? "" : e.target.value)}
                      >
                        {FABRIC_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                        <option value="__custom">Bahan lainnya…</option>
                      </select>
                      {!FABRIC_OPTIONS.includes(sFabric) && (
                        <input className="m-input" value={sFabric} onChange={e => setSFabric(e.target.value)} placeholder="Tulis jenis bahan" />
                      )}
                    </div>
                    <div className="m-field">
                      <label htmlFor="s-color">Profil warna</label>
                      <select id="s-color" className="m-select" value={COLOR_PROFILES.includes(sColor) ? sColor : "sRGB"} onChange={e => setSColor(e.target.value)}>
                        {COLOR_PROFILES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <div className="m-label">Bleed cetak (mm)</div>
                      <Stepper
                        id="s-bleed"
                        value={sBleed}
                        onChange={setSBleed}
                        min={0}
                        max={50}
                        step={1}
                        format={n => `${n} mm`}
                        ariaLabel="Bleed cetak"
                        chips={[0, 3, 5, 10].map(v => ({ value: v, label: `${v} mm` }))}
                      />
                    </div>
                    <div className="m-field">
                      <div className="m-label">Resolusi cetak (DPI)</div>
                      <Stepper
                        id="s-dpi"
                        value={sDpi}
                        onChange={setSDpi}
                        min={0}
                        max={2400}
                        step={50}
                        format={n => `${n} DPI`}
                        ariaLabel="Resolusi cetak"
                        chips={[150, 300, 600].map(v => ({ value: v, label: `${v} DPI` }))}
                      />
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
                      <label htmlFor="sl-valid">Berlaku sampai</label>
                      <input id="sl-valid" className="m-input" type="datetime-local" min={localInput(0)} value={slotValid} onChange={e => setSlotValid(e.target.value)} required />
                    </div>
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <div className="m-label">Sisa kapasitas (pcs)</div>
                      <Stepper
                        id="sl-rem"
                        value={slotRemaining}
                        onChange={setSlotRemaining}
                        min={0}
                        max={1000000}
                        step={50}
                        format={n => `${n.toLocaleString("id-ID")} pcs`}
                        ariaLabel="Sisa kapasitas slot"
                        chips={[50, 100, 500, 1000].map(v => ({ value: v, label: `${v.toLocaleString("id-ID")}` }))}
                      />
                    </div>
                    <div className="m-field">
                      <div className="m-label">MOQ slot</div>
                      <Stepper
                        id="sl-moq"
                        value={slotMoq}
                        onChange={setSlotMoq}
                        min={1}
                        max={10000}
                        step={1}
                        format={n => `${n} pcs`}
                        ariaLabel="MOQ slot"
                        chips={[1, 12, 24, 50].map(v => ({ value: v, label: `${v} pcs` }))}
                      />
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
                  <div className="m-form-grid">
                    <div className="m-field">
                      <label htmlFor="o-prod">Kategori</label>
                      <select id="o-prod" className="m-select" value={oProduct} onChange={e => setOProduct(e.target.value)}>
                        {PRODUCTS.map(p => <option key={p}>{p}</option>)}
                      </select>
                    </div>
                    <div className="m-field">
                      <label htmlFor="o-valid">Berlaku sampai</label>
                      <input id="o-valid" className="m-input" type="datetime-local" min={localInput(0)} value={oValid} onChange={e => setOValid(e.target.value)} required />
                    </div>
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <div className="m-label">Jumlah (pcs)</div>
                      <Stepper
                        id="o-qty"
                        value={oQty}
                        onChange={setOQty}
                        min={1}
                        max={10000}
                        step={1}
                        format={n => `${n.toLocaleString("id-ID")} pcs`}
                        ariaLabel="Jumlah penawaran"
                        chips={[12, 24, 50, 100].map(v => ({ value: v, label: `${v} pcs` }))}
                      />
                    </div>
                    <div className="m-field">
                      <div className="m-label">Harga satuan (kelipatan Rp 1.000)</div>
                      <Stepper
                        id="o-unit"
                        value={oUnit}
                        onChange={setOUnit}
                        min={1000}
                        max={100_000_000}
                        step={1000}
                        format={fmtIdr}
                        ariaLabel="Harga satuan penawaran"
                        chips={[65000, 89000, 95000, 119000].map(v => ({ value: v, label: fmtIdr(v) }))}
                      />
                    </div>
                  </div>
                  <div className="m-form-grid">
                    <div className="m-field">
                      <div className="m-label">Lead produksi (hari)</div>
                      <Stepper
                        id="o-lead"
                        value={oLead}
                        onChange={setOLead}
                        min={1}
                        max={120}
                        step={1}
                        format={n => `${n} hari`}
                        ariaLabel="Lead penawaran"
                        chips={[7, 14, 21, 30].map(d => ({ value: d, label: `${d} hari` }))}
                      />
                    </div>
                    <div className="m-field">
                      <label htmlFor="o-note">Catatan</label>
                      <input id="o-note" className="m-input" maxLength={300} value={oNote} onChange={e => setONote(e.target.value)} placeholder="Opsional" />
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
              <NegotiationInbox items={data?.negotiations || []} vendorId={vendorId} act={act} busy={busy} />
              {orders.length === 0 && <div className="m-empty">Belum ada pesanan yang ditugaskan ke vendor ini.</div>}
              {orders.map((o: any) => {
                const f = fulfByOrder.get(o.id) || {}
                if (f.decision && f.decision !== "accepted") {
                  return <DecisionCard key={o.id} order={o} fulfillment={f} vendorId={vendorId} act={act} busy={busy} payoutAmount={(data?.payouts || []).find((p: any) => p.order_id === o.id)?.amount_idr ?? null} />
                }
                const state = f.production_state || "-"
                const steps = NEXT_STEPS[state] || []
                const checks = qcAll.filter((q: any) => q.order_id === o.id)
                const packet = packetByOrder.get(o.id)
                const buyerApproved = !!f.proof_approved_at
                const snapshot = o.snapshot || {}
                return (
                  <div key={o.id} className="m-card m-stack">
                    <OrderChat orderId={o.id} />
                    <div className="m-panel-title" style={{ marginBottom: 0 }}>
                      <div>
                        <h2 className="m-h3" style={{ margin: 0 }}>Pesanan #{o.id.slice(0, 8)}</h2>
                        {f.ready_on && <span className="m-pill m-pill-ok" style={{ marginRight: 6 }}>Janji siap {fmtDate(f.ready_on)}</span>}
                        {f.cancelled_at && <span className="m-pill m-pill-danger" style={{ marginRight: 6 }}>Dibatalkan pembeli</span>}
                        <span className="m-small m-muted">{o.kind} · harga jual {fmtIdr(o.total_idr)} · dibuat {fmtDate(o.created_at)} · bayar {o.paid_at ? fmtDate(o.paid_at) : "belum"}</span>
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

                    {(canOps || isOwner) && !f.cancelled_at && <DelayNotice order={o} fulfillment={f} vendorId={vendorId} act={act} busy={busy} />}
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
