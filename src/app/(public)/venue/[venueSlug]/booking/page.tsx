import { redirect } from "next/navigation"

export default async function VenueBookingPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params
  redirect(`/booking?venue=${encodeURIComponent(venueSlug)}`)
}
