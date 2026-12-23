/** Pure helpers for Merch forms (slugs, stepper rounding, margin preview, SKU, subsidy). */

/** Convert a free-text store or vendor name into a clean lowercase hyphenated slug. */
export function slugify(input: string, maxLen = 48): string {
  const limit = Math.max(1, Math.floor(maxLen))
  return String(input ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, limit)
    .replace(/-+$/g, "")
}

/** Sanitize a manually edited slug to keep only lowercase letters, digits, and hyphens. */
export function sanitizeSlug(input: string, maxLen = 48): string {
  const limit = Math.max(1, Math.floor(maxLen))
  return String(input ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, limit)
}

/** Round a numeric value to the nearest multiple of `step`, clamped to `[min, max]`. */
export function roundToStep(value: number, step: number, min: number, max: number): number {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  if (!Number.isFinite(value)) return lo
  const s = Number.isFinite(step) && step > 0 ? step : 1
  const rounded = s <= 1 ? Math.round(value) : Math.round(value / s) * s
  if (rounded < lo) return lo
  if (rounded > hi) return hi
  return rounded
}

/** Step a value up (+1) or down (-1) cleanly to the next multiple of `step`, clamped to `[min, max]`. */
export function stepValue(
  current: number,
  direction: -1 | 1,
  step: number,
  min: number,
  max: number,
): number {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  const base = Number.isFinite(current) ? current : lo
  const s = Number.isFinite(step) && step > 0 ? step : 1
  if (s <= 1) {
    const next = Math.round(base) + direction
    return Math.min(hi, Math.max(lo, next))
  }
  const next = direction > 0
    ? (Math.floor(base / s) + 1) * s
    : (Math.ceil(base / s) - 1) * s
  return Math.min(hi, Math.max(lo, next))
}

/** Compute selling price from base cost + margin percentage, rounded to `roundStep` (default Rp 1.000). */
export function priceWithMargin(baseIdr: number, marginPct: number, roundStep = 1000): number {
  const base = Number.isFinite(baseIdr) && baseIdr > 0 ? baseIdr : 0
  const pct = Number.isFinite(marginPct) ? Math.min(100, Math.max(0, marginPct)) : 0
  if (base === 0) return 0
  const raw = base * (1 + pct / 100)
  const s = Number.isFinite(roundStep) && roundStep > 0 ? roundStep : 1
  const rounded = Math.round(raw / s) * s
  return Math.max(base, rounded)
}

/** Suggest a valid vendor service SKU (`^[A-Z0-9][A-Z0-9-]{2,31}$`) from category + motif/variant. */
export function suggestSku(category: string, motif = ""): string {
  const clean = (v: string) =>
    String(v ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
  const parts = [clean(category), clean(motif)].filter(Boolean)
  let sku = parts.join("-").slice(0, 32).replace(/-+$/g, "")
  if (!sku) sku = "MERCH-01"
  while (sku.length < 3) sku += "0"
  return sku
}

/** Convert a sponsor subsidy percentage into a valid Rupiah nominal within `[min, max]`. */
export function subsidyFromPct(
  baseTotalIdr: number,
  pct: number,
  min = 50_000,
  max = 50_000_000,
  roundStep = 10_000,
): number {
  const base = Number.isFinite(baseTotalIdr) && baseTotalIdr > 0 ? baseTotalIdr : 5_000_000
  const clampedPct = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0
  const raw = (base * clampedPct) / 100
  return roundToStep(raw, roundStep, min, max)
}

/** Compute half of a remaining payable/refundable amount rounded to `step` (default Rp 5.000). */
export function halfAmount(totalIdr: number, step = 5000): number {
  if (!Number.isFinite(totalIdr) || totalIdr <= 0) return 0
  const hi = Math.floor(totalIdr)
  if (hi === 1) return 1
  const half = Math.floor(hi / 2)
  const lo = Math.min(step, hi)
  if (hi < step) return Math.max(1, half)
  return roundToStep(half, step, lo, hi)
}
