import Link from "next/link"
import { TopBar } from "@/components/shared/TopBar"
import { PublicVenueCard } from "@/components/public/PublicVenueCard"
import { VenueFilterBar } from "@/components/public/VenueFilterBar"
import { getVenueDirectory, applyVenueFilters, parseVenueFilters, getAvailableVenueIds } from "@/lib/venue-directory"

export const dynamic = "force-dynamic"

const FILTERS: { label: string; q: string; href: string }[] = [
  { label: "Semua", q: "", href: "/venues" },
  { label: "Futsal", q: "futsal", href: "/venues?q=futsal" },
  { label: "Mini Soccer", q: "mini soccer", href: `/venues?q=${encodeURIComponent("mini soccer")}` },
  { label: "Basket", q: "basket", href: "/venues?q=basket" },
  { label: "Fitness", q: "fitness", href: "/venues?q=fitness" },
  { label: "Akademi", q: "akademi", href: "/venues?q=akademi" },
]

export default async function VenuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const filters = parseVenueFilters(params)
  const q = filters.q
  const hasFilter = Boolean(q || filters.city || filters.sport || filters.service || filters.max || filters.sort || filters.date || filters.time)

  const directory = await getVenueDirectory()
  let results = applyVenueFilters(directory.venues, filters)
  let availabilityNote: string | null = null
  if (filters.date && filters.time) {
    const avail = await getAvailableVenueIds(filters.date, filters.time)
    if (avail.error) {
      availabilityNote = avail.error
      results = []
    } else {
      results = results.filter((v) => v.bookable && avail.ids.has(v.id))
    }
  } else if (filters.date || filters.time) {
    availabilityNote = "Pilih tanggal dan jam sekaligus untuk melihat lapangan yang kosong."
  }

  return (
    <div className="pub">
      <TopBar
        title="Semua venue"
        sub={`${directory.totalVenues} venue · ${directory.bookableVenues} bisa dibooking langsung`}
        mobileOnly
      />

      <div className="pub-page">
        <div className="pub-page-head hidden md:block">
          <h1 className="pub-page-title">Semua venue</h1>
          <p className="pub-page-sub">
            {directory.totalVenues} venue · {directory.bookableVenues} bisa dibooking langsung
          </p>
        </div>

        <div className="pub-toolbar">
          <VenueFilterBar cities={directory.cities} values={filters} variant="dark" id="venues" showSort showMore />

          <div className="pub-filters pub-chips" aria-label="Saring cabang olahraga">
            {FILTERS.map((filter) => {
              const active = q.toLowerCase() === filter.q
              return (
                <Link
                  key={filter.label}
                  className="pub-chip"
                  href={filter.href}
                  aria-current={active ? "true" : undefined}
                >
                  {filter.label}
                </Link>
              )
            })}
          </div>
        </div>

        {availabilityNote && <p className="pub-count" role="status" style={{ color: "#FFB3BE" }}>{availabilityNote}</p>}
        <p className="pub-count" role="status">
          <strong>{results.length} venue</strong>
          {filters.date && filters.time && !availabilityNote ? <> kosong pada {filters.date} pukul {filters.time}</> : hasFilter ? <> sesuai filter</> : <> siap dibooking</>}
          {hasFilter && (
            <>
              {" · "}
              <Link href="/venues" className="pub-more" style={{ display: "inline-flex", verticalAlign: "baseline" }}>
                Reset filter
              </Link>
            </>
          )}
        </p>

        {results.length > 0 ? (
          <div className="pub-venues pub-venues--dense">
            {results.map((venue) => (
              <PublicVenueCard key={venue.id} venue={venue} />
            ))}
          </div>
        ) : (
          <div className="pub-empty">
            <h2>Tidak ada venue yang cocok</h2>
            <p>Coba longgarkan filter: pilih semua kota, semua harga, atau cabang lain.</p>
            <div className="pub-empty-actions">
              <Link className="pub-btn pub-btn-primary" href="/venues">Lihat semua venue</Link>
              <Link className="pub-btn" href="/venues?q=futsal">Futsal</Link>
              <Link className="pub-btn" href={`/venues?q=${encodeURIComponent("mini soccer")}`}>Mini Soccer</Link>
              <Link className="pub-btn" href="/venues?q=basket">Basket</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
