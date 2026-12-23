export interface BookingVenueRef {
  name?: string | null
  slug?: string | null
}

export interface BookingCourtRef {
  name?: string | null
  venues?: BookingVenueRef | BookingVenueRef[] | null
}

export interface BookingCourtSlotRef {
  court_id?: string | null
  courts?: BookingCourtRef | BookingCourtRef[] | null
}

export interface BookingLike {
  id: string
  booking_date: string
  start_time?: string | null
  end_time?: string | null
  final_price?: number | string | null
  status: string
  created_at?: string | null
  venues?: BookingVenueRef | BookingVenueRef[] | null
  courts?: BookingCourtRef | BookingCourtRef[] | null
  court_slots?: BookingCourtSlotRef | BookingCourtSlotRef[] | null
}

export interface GroupedBookings<T extends BookingLike = BookingLike> {
  upcoming: T[]
  history: T[]
  payments: T[]
}

export interface ResolvedBookingPlace {
  venueName: string
  courtName: string
  venueSlug: string | null
}

const HISTORY_STATUSES = new Set(["completed", "cancelled", "refunded"])
const PAYMENT_STATUSES = new Set(["confirmed", "completed"])

function firstOf<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function parseLocalDateTime(dateStr: string | null | undefined, timeStr: string | null | undefined, fallbackEndOfDay: boolean): Date | null {
  if (!dateStr) return null
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim())
  if (!dateMatch) return null

  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])

  let hour = fallbackEndOfDay ? 23 : 0
  let minute = fallbackEndOfDay ? 59 : 0
  let second = fallbackEndOfDay ? 59 : 0

  if (timeStr) {
    const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(timeStr.trim())
    if (timeMatch) {
      hour = Number(timeMatch[1])
      minute = Number(timeMatch[2])
      second = timeMatch[3] ? Number(timeMatch[3]) : 0
    }
  }

  const parsed = new Date(year, month - 1, day, hour, minute, second, 0)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function sortTimestamp(booking: BookingLike): number {
  const start = parseLocalDateTime(booking.booking_date, booking.start_time, false)
  if (start) return start.getTime()
  if (booking.created_at) {
    const created = Date.parse(booking.created_at)
    if (!Number.isNaN(created)) return created
  }
  return 0
}

function compareAsc(a: BookingLike, b: BookingLike): number {
  const diff = sortTimestamp(a) - sortTimestamp(b)
  if (diff !== 0) return diff
  return a.id.localeCompare(b.id)
}

function compareDesc(a: BookingLike, b: BookingLike): number {
  const diff = sortTimestamp(b) - sortTimestamp(a)
  if (diff !== 0) return diff
  const createdA = a.created_at ? Date.parse(a.created_at) : 0
  const createdB = b.created_at ? Date.parse(b.created_at) : 0
  if (!Number.isNaN(createdA) && !Number.isNaN(createdB) && createdB !== createdA) {
    return createdB - createdA
  }
  return a.id.localeCompare(b.id)
}

/**
 * Mengelompokkan booking pengguna ke tiga tab:
 * - upcoming ("Akan datang"): belum selesai/dibatalkan dan waktu berakhir >= now (urut terdekat dulu)
 * - history ("Selesai dan dibatalkan"): berstatus completed/cancelled/refunded atau waktunya sudah lewat (urut terbaru dulu)
 * - payments ("Pembayaran"): berstatus confirmed atau completed (urut terbaru dulu)
 */
export function groupBookings<T extends BookingLike>(
  bookings: readonly T[],
  now: Date = new Date()
): GroupedBookings<T> {
  const upcoming: T[] = []
  const history: T[] = []
  const payments: T[] = []
  const nowMs = now.getTime()

  for (const booking of bookings) {
    const status = String(booking.status || "").toLowerCase()

    if (PAYMENT_STATUSES.has(status)) {
      payments.push(booking)
    }

    if (HISTORY_STATUSES.has(status)) {
      history.push(booking)
      continue
    }

    const endAt = parseLocalDateTime(
      booking.booking_date,
      booking.end_time || booking.start_time,
      true
    )

    if (endAt !== null && endAt.getTime() < nowMs) {
      history.push(booking)
    } else {
      upcoming.push(booking)
    }
  }

  upcoming.sort(compareAsc)
  history.sort(compareDesc)
  payments.sort(compareDesc)

  return { upcoming, history, payments }
}

/**
 * Mengambil nama venue dan nama lapangan dari relasi booking yang tersedia
 * (mendukung struktur court_slots.courts.venues, courts.venues, maupun venues langsung).
 */
export function resolveBookingPlace(booking: BookingLike): ResolvedBookingPlace {
  const slot = firstOf(booking.court_slots)
  const courtFromSlot = firstOf(slot?.courts)
  const directCourt = firstOf(booking.courts)
  const court = courtFromSlot || directCourt

  const directVenue = firstOf(booking.venues)
  const venueFromCourt = firstOf(court?.venues)
  const venue = directVenue || venueFromCourt

  const courtName = court?.name?.trim() || "Lapangan"
  const venueName = venue?.name?.trim() || ""
  const venueSlug = venue?.slug?.trim() || null

  return { venueName, courtName, venueSlug }
}
