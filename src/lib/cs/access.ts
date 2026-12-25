import type { CsRefType } from "./topics"

export interface CsConversation {
  id: string; requester_id: string; scope: "venue" | "merch" | "umum"; topic: string
  ref_type: CsRefType | null; ref_id: string | null; venue_id: string | null; vendor_id: string | null
  subject: string; status: "open" | "waiting_customer" | "resolved"; is_problem: boolean
  assigned_to: string | null; first_response_due_at: string; first_responded_at: string | null
  last_message_at: string; last_sender_role: string; resolved_at: string | null; csat: number | null; created_at: string
}

/** Siapa yang sedang mengakses dan percakapan mana yang boleh dilihatnya. */
export interface CsActor {
  userId: string
  platformAdmin: boolean
  merchAdmin: boolean
  venueIds: string[]
  vendorIds: string[]
}

export const isStaffActor = (a: CsActor) => a.platformAdmin || a.merchAdmin || a.venueIds.length > 0 || a.vendorIds.length > 0

/** Mitra hanya melihat percakapan tentang booking/pesanan miliknya; admin melihat sesuai workspace. */
export function canAccess(a: CsActor, c: CsConversation): "customer" | "staff" | null {
  if (c.requester_id === a.userId) return "customer"
  if (a.platformAdmin) return "staff"
  if (c.scope === "merch" && (a.merchAdmin || (c.vendor_id && a.vendorIds.includes(c.vendor_id)))) return "staff"
  if (c.scope === "venue" && c.venue_id && a.venueIds.includes(c.venue_id)) return "staff"
  return null
}


/** Tautan percakapan untuk tim: ruang kerja venue untuk mitra venue, halaman mitra untuk vendor, kotak masuk admin untuk admin. */
export function staffLink(kind: "venue" | "vendor" | "admin", conversationId: string, venueSlug?: string | null): string {
  if (kind === "venue" && venueSlug) return `/admin/w/${venueSlug}/bantuan?c=${conversationId}`
  if (kind === "vendor") return `/merch/partner/bantuan?c=${conversationId}`
  return `/admin/cs/${conversationId}`
}
