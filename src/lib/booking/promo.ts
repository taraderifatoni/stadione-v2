export interface Promo {
  id: string
  venue_id: string
  code: string
  discount_type: "percentage" | "fixed"
  discount_value: number
  min_booking_hours: number
  valid_from: string
  valid_until: string
  max_usage: number | null
  current_usage: number
  is_active: boolean
}

export async function validatePromo(venueId: string, code: string, totalHours: number): Promise<{ valid: boolean; error?: string; code?: string; promo?: Promo }> {
  // Server lookup: the promos table is not readable by customers (see migration 20261223000001).
  try {
    const res = await fetch("/api/booking/promo", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venueId, code, hours: totalHours }),
    })
    const data = await res.json()
    if (!data.valid) return { valid: false, error: data.error || "Kode promo tidak valid", code: data.code }
    return { valid: true, promo: data.promo as Promo }
  } catch {
    return { valid: false, error: "Gagal memeriksa kode promo" }
  }
}

export function applyPromo(basePrice: number, promo: Promo): { discount: number; finalPrice: number } {
  let discount = 0
  if (promo.discount_type === "percentage") {
    discount = basePrice * (promo.discount_value / 100)
  } else {
    discount = promo.discount_value
  }
  return {
    discount: Math.min(discount, basePrice),
    finalPrice: Math.max(0, basePrice - discount),
  }
}
