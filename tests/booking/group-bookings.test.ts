import test from "node:test"
import assert from "node:assert/strict"
import {
  groupBookings,
  resolveBookingPlace,
  type BookingLike,
} from "../../src/lib/booking/group-bookings.ts"

const NOW = new Date(2026, 11, 24, 15, 0, 0) // 24 Des 2026 15:00 waktu lokal

function makeBooking(overrides: Partial<BookingLike> & { id: string }): BookingLike {
  return {
    booking_date: "2026-12-25",
    start_time: "18:00:00",
    end_time: "20:00:00",
    final_price: 200000,
    status: "confirmed",
    created_at: "2026-12-20T10:00:00Z",
    ...overrides,
  }
}

test("memisahkan booking akan datang, selesai/dibatalkan, dan pembayaran", () => {
  const input: BookingLike[] = [
    makeBooking({ id: "upcoming-far", booking_date: "2026-12-28", start_time: "19:00", end_time: "21:00", status: "confirmed" }),
    makeBooking({ id: "upcoming-soon", booking_date: "2026-12-25", start_time: "08:00", end_time: "10:00", status: "pending" }),
    makeBooking({ id: "done-past", booking_date: "2026-12-10", start_time: "18:00", end_time: "20:00", status: "completed" }),
    makeBooking({ id: "cancelled-future", booking_date: "2026-12-30", start_time: "18:00", end_time: "20:00", status: "cancelled" }),
    makeBooking({ id: "refunded-past", booking_date: "2026-12-12", start_time: "16:00", end_time: "18:00", status: "refunded" }),
  ]

  const result = groupBookings(input, NOW)

  assert.deepEqual(
    result.upcoming.map((b) => b.id),
    ["upcoming-soon", "upcoming-far"]
  )
  assert.deepEqual(
    result.history.map((b) => b.id),
    ["cancelled-future", "refunded-past", "done-past"]
  )
  assert.deepEqual(
    result.payments.map((b) => b.id),
    ["upcoming-far", "done-past"]
  )
})

test("booking hari ini yang sedang berlangsung atau belum berakhir tetap di akan datang", () => {
  const playingNow = makeBooking({
    id: "playing-now",
    booking_date: "2026-12-24",
    start_time: "14:00:00",
    end_time: "16:00:00",
    status: "confirmed",
  })
  const laterToday = makeBooking({
    id: "later-today",
    booking_date: "2026-12-24",
    start_time: "19:00:00",
    end_time: "21:00:00",
    status: "ongoing",
  })
  const endedEarlier = makeBooking({
    id: "ended-earlier",
    booking_date: "2026-12-24",
    start_time: "10:00:00",
    end_time: "12:00:00",
    status: "confirmed",
  })

  const result = groupBookings([laterToday, endedEarlier, playingNow], NOW)

  assert.deepEqual(
    result.upcoming.map((b) => b.id),
    ["playing-now", "later-today"]
  )
  assert.deepEqual(
    result.history.map((b) => b.id),
    ["ended-earlier"]
  )
  // ended-earlier berstatus confirmed sehingga tetap tercatat di riwayat pembayaran
  assert.deepEqual(
    result.payments.map((b) => b.id),
    ["playing-now", "ended-earlier"]
  )
})

test("booking berstatus confirmed di tanggal lampau masuk riwayat dan tetap ada di pembayaran", () => {
  const staleConfirmed = makeBooking({
    id: "stale-confirmed",
    booking_date: "2026-12-01",
    start_time: "18:00",
    end_time: "19:00",
    status: "confirmed",
  })

  const result = groupBookings([staleConfirmed], NOW)

  assert.equal(result.upcoming.length, 0)
  assert.deepEqual(result.history.map((b) => b.id), ["stale-confirmed"])
  assert.deepEqual(result.payments.map((b) => b.id), ["stale-confirmed"])
})

test("tab pembayaran hanya menyertakan status confirmed dan completed", () => {
  const input: BookingLike[] = [
    makeBooking({ id: "b-pending", status: "pending" }),
    makeBooking({ id: "b-cancelled", status: "cancelled" }),
    makeBooking({ id: "b-refunded", status: "refunded" }),
    makeBooking({ id: "b-confirmed", booking_date: "2026-12-26", status: "confirmed" }),
    makeBooking({ id: "b-completed", booking_date: "2026-12-20", status: "completed" }),
  ]

  const result = groupBookings(input, NOW)

  assert.deepEqual(
    result.payments.map((b) => b.id),
    ["b-confirmed", "b-completed"]
  )
})

test("daftar kosong mengembalikan tiga grup kosong dan tidak mengubah array asal", () => {
  const empty = groupBookings([], NOW)
  assert.deepEqual(empty, { upcoming: [], history: [], payments: [] })

  const original = [
    makeBooking({ id: "b2", booking_date: "2026-12-29" }),
    makeBooking({ id: "b1", booking_date: "2026-12-25" }),
  ]
  const snapshot = original.map((b) => b.id)
  groupBookings(original, NOW)
  assert.deepEqual(
    original.map((b) => b.id),
    snapshot
  )
})

test("resolveBookingPlace membaca nama lapangan dan venue dari relasi bertingkat maupun langsung", () => {
  const fromSlot = resolveBookingPlace(
    makeBooking({
      id: "slot-rel",
      court_slots: {
        court_id: "c1",
        courts: {
          name: "Lapangan Vinyl A",
          venues: { name: "Garuda Futsal Arena", slug: "garuda-futsal-arena" },
        },
      },
    })
  )
  assert.deepEqual(fromSlot, {
    venueName: "Garuda Futsal Arena",
    courtName: "Lapangan Vinyl A",
    venueSlug: "garuda-futsal-arena",
  })

  const fromDirectCourt = resolveBookingPlace(
    makeBooking({
      id: "direct-court",
      courts: {
        name: "Lapangan 2",
        venues: { name: "Senayan Mini Soccer Park" },
      },
    })
  )
  assert.deepEqual(fromDirectCourt, {
    venueName: "Senayan Mini Soccer Park",
    courtName: "Lapangan 2",
    venueSlug: null,
  })

  const fallback = resolveBookingPlace(makeBooking({ id: "no-rel" }))
  assert.deepEqual(fallback, {
    venueName: "",
    courtName: "Lapangan",
    venueSlug: null,
  })
})
