// Seeds shared QA fixtures through the real app APIs + the QA-only SQL hook.
// Safe to call repeatedly (idempotent by checking existing rows first).
import { makeClient, PASS } from './test-client.mjs'
import { sql, assert, futureIso } from './lib.mjs'

export const RATES = [
  { zone: 'DIY', carrier: 'JNE', service: 'REG', base_idr: 8000, per_unit_idr: 1500, etd_min_days: 1, etd_max_days: 2 },
  { zone: 'Jateng', carrier: 'JNE', service: 'REG', base_idr: 9000, per_unit_idr: 1500, etd_min_days: 1, etd_max_days: 3 },
  { zone: 'Jabodetabek', carrier: 'JNE', service: 'REG', base_idr: 12000, per_unit_idr: 1800, etd_min_days: 2, etd_max_days: 3 },
  { zone: 'Jawa', carrier: 'JNE', service: 'REG', base_idr: 11000, per_unit_idr: 1600, etd_min_days: 2, etd_max_days: 4 },
  { zone: 'Bali', carrier: 'JNE', service: 'REG', base_idr: 18000, per_unit_idr: 2200, etd_min_days: 2, etd_max_days: 5 },
  { zone: 'Sumatera', carrier: 'JNE', service: 'REG', base_idr: 26000, per_unit_idr: 3200, etd_min_days: 3, etd_max_days: 6 },
  { zone: 'Kalimantan', carrier: 'JNE', service: 'REG', base_idr: 28000, per_unit_idr: 3400, etd_min_days: 3, etd_max_days: 6 },
  { zone: 'Sulawesi', carrier: 'JNE', service: 'REG', base_idr: 32000, per_unit_idr: 3800, etd_min_days: 4, etd_max_days: 7 },
  { zone: 'MalukuPapua', carrier: 'JNE', service: 'REG', base_idr: 45000, per_unit_idr: 5200, etd_min_days: 5, etd_max_days: 9 },
]

export const COMPLETE_PROFILE = {
  fabric: 'Dryfit 160gsm',
  color_profile: 'CMYK coated',
  bleed_mm: 3,
  dpi: 300,
  font_outlined: true,
  sample_approved: true,
  qc_checklist: ['qty_size', 'name_number', 'logo_color_stitch'],
}

export async function seedShippingRates() {
  for (const r of RATES) {
    await sql(
      `insert into public.merch_shipping_rates(zone,carrier,service,base_idr,per_unit_idr,etd_min_days,etd_max_days,active)
       values ($1,$2,$3,$4,$5,$6,$7,true)
       on conflict (zone,carrier,service) do update set base_idr=excluded.base_idr, per_unit_idr=excluded.per_unit_idr,
         etd_min_days=excluded.etd_min_days, etd_max_days=excluded.etd_max_days, active=true`,
      [r.zone, r.carrier, r.service, r.base_idr, r.per_unit_idr, r.etd_min_days, r.etd_max_days],
    )
  }
}

/** Ensure vendor1 owns a verified vendor with a complete-profile service & fresh slot for `product`. */
export async function ensureVendor({ email = 'vendor1@qa.merch.test', slug = 'vendor-qa-satu', name = 'Vendor QA Satu', product = 'Bola', unit = 75000 } = {}) {
  const vc = await makeClient(email)
  let p = await vc.get('/api/merch/partner')
  let vendor = (p.data?.vendors || []).find(v => v.slug === slug)
  if (!vendor) {
    const r = await vc.post('/api/merch/partner', { action: 'vendor_create', slug, name, city: 'Yogyakarta', contact_email: email, capacity_per_day: 500, lead_days: 7 })
    assert(r.status === 201 && r.data?.ok, `vendor_create failed: ${r.status} ${JSON.stringify(r.data)}`)
    vendor = r.data.vendor
  }
  let svc = (p.data?.services || []).find(s => s.category === product)
  if (!svc) {
    const r = await vc.post('/api/merch/partner', {
      action: 'service_create', vendorId: vendor.id, category: product, sku: `SKU-${product.toUpperCase().replace(/[^A-Z0-9]/g, '')}-1`,
      unit_idr: unit, moq: 1, lead_days: 7, active: true,
      tiers: [{ min_qty: 2, unit_idr: unit - 5000 }],
      production_profile: COMPLETE_PROFILE,
    })
    assert(r.status === 201 && r.data?.ok, `service_create failed: ${r.status} ${JSON.stringify(r.data)}`)
    svc = r.data.service
  }
  let slot = (p.data?.slots || []).find(s => s.service_id === svc.id && s.active && s.remaining >= 1000 && new Date(s.valid_until).getTime() > Date.now())
  if (!slot) {
    const r = await vc.post('/api/merch/partner', {
      action: 'slot_create', vendorId: vendor.id, serviceId: svc.id, remaining: 5000, moq: 1,
      valid_until: futureIso(72), label: 'QA slot',
    })
    assert(r.status === 201 && r.data?.ok, `slot_create failed: ${r.status} ${JSON.stringify(r.data)}`)
    slot = r.data.slot
  }
  const admin = await makeClient('admin')
  const adminData = await admin.get('/api/merch/admin')
  assert(adminData.status === 200, `admin GET failed ${adminData.status} ${JSON.stringify(adminData.data)}`)
  if (vendor.status !== 'verified') {
    const r = await admin.post('/api/merch/admin', { action: 'vendor_verify', vendorId: vendor.id, decision: 'verified' })
    assert(r.status === 200 && r.data?.ok, `vendor_verify failed ${r.status} ${JSON.stringify(r.data)}`)
    vendor = { ...vendor, status: 'verified' }
  }
  return { vendor, service: svc, slot, client: vc }
}

/** Save a fresh design owned by `client` (buyer1 by default). */
export async function createDesign(client, name = 'Desain QA', overrides = {}) {
  const body = {
    name, product: 'Bola', template: 3, colors: ['#14224d', '#4893ff', '#ffffff'],
    font: 0, collar: 'Bulat', sleeve: 'Pendek', name_text: 'RAMA', number_text: '10', position: 0,
    ...overrides,
  }
  const r = await client.post('/api/merch/designs', body)
  assert(r.status === 200 && r.data?.ok, `design save failed ${r.status} ${JSON.stringify(r.data)}`)
  return r.data
}

export { makeClient, PASS }
