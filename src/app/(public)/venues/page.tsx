import Link from "next/link"
import { Search } from "lucide-react"
import { TopBar } from "@/components/shared/TopBar"
import { PublicVenueCard } from "@/components/public/PublicVenueCard"
import { getVenueDirectory, matchesDirectoryQuery } from "@/lib/venue-directory"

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
  const raw = params.q
  const q = (Array.isArray(raw) ? raw[0] : raw || "").trim()

  const directory = await getVenueDirectory()
  const results = q ? directory.venues.filter((venue) => matchesDirectoryQuery(venue, q)) : directory.venues

  return (
    <div className="pub">
      <TopBar
        title="Semua venue"
        sub={`${directory.totalVenues} venue aktif · ${directory.totalCourts} lapangan`}
        mobileOnly
      />

      <div className="pub-page">
        <div className="pub-page-head hidden md:block">
          <h1 className="pub-page-title">Semua venue</h1>
          <p className="pub-page-sub">
            {directory.totalVenues} venue aktif · {directory.totalCourts} lapangan
          </p>
        </div>

        <div className="pub-toolbar">
          <form className="pub-search" action="/venues" method="get" role="search">
            <Search size={18} className="pub-search-icon" aria-hidden="true" />
            <input
              className="pub-search-input"
              id="venues-search"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Cari venue atau kota"
              aria-label="Cari venue olahraga"
              autoComplete="off"
            />
            <button className="pub-search-btn" type="submit">Cari</button>
          </form>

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

        <p className="pub-count" role="status">
          <strong>{results.length} venue</strong>
          {q ? <> untuk &ldquo;{q}&rdquo;</> : <> siap dibooking</>}
          {q && (
            <>
              {" · "}
              <Link href="/venues" className="pub-more" style={{ display: "inline-flex", verticalAlign: "baseline" }}>
                Reset pencarian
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
            <h2>Tidak ada venue untuk &ldquo;{q}&rdquo;</h2>
            <p>Coba nama venue, kota, atau pilih cabang olahraga di bawah ini.</p>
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
