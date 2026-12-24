import "./booking.css"
import { BookingFlow, type BookableVenue } from "./BookingFlow"
import { getVenueDirectory } from "@/lib/venue-directory"

export const dynamic = "force-dynamic"

export default async function BookingPage() {
  const directory = await getVenueDirectory().catch(() => null)
  const venues: BookableVenue[] = (directory?.venues || [])
    .filter((v) => v.bookable && v.sport !== "gym" && v.courtCount > 0)
    .map((v) => ({ id: v.id, name: v.name, slug: v.slug, city: v.city, sport: v.sport, courtCount: v.courtCount, minPrice: v.minPrice ?? null }))
  return <BookingFlow venues={venues} />
}
