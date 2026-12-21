import Link from "next/link"
import { Search, MapPin, ChevronRight } from "lucide-react"
import { TopBar } from "@/components/shared/TopBar"
import { PublicVenueCard } from "@/components/public/PublicVenueCard"
import { SPORTS, VenueArt, formatRupiah, type SportKey } from "@/lib/sport-art"
import { getVenueDirectory, matchesDirectoryQuery } from "@/lib/venue-directory"

export const dynamic = "force-dynamic"

const SPORT_TILES: { key: SportKey; label: string; href: string }[] = [
  { key: "futsal", label: "Futsal", href: "/venues?q=futsal" },
  { key: "soccer", label: "Mini Soccer", href: `/venues?q=${encodeURIComponent("mini soccer")}` },
  { key: "basket", label: "Basket", href: "/venues?q=basket" },
  { key: "gym", label: "Fitness", href: "/fitness" },
  { key: "academy", label: "Akademi", href: "/academy" },
]

export default async function HomePage() {
  const directory = await getVenueDirectory()
  const { venues, totalVenues, totalCourts, topCities, membershipCount, academyCount } = directory

  const featured = venues.find((venue) => venue.courtCount > 0) || venues[0] || null
  const topVenues = venues.slice(0, 6)

  const cityLabel = topCities.length ? `${topCities.join(", ")} dan sekitarnya` : "seluruh Indonesia"

  function tileCount(key: SportKey): string {
    if (key === "gym") return membershipCount ? `${membershipCount} venue` : "Segera"
    if (key === "academy") return academyCount ? `${academyCount} venue` : "Segera"
    const query = SPORTS[key].query || key
    const count = venues.filter((venue) => matchesDirectoryQuery(venue, query)).length
    return count ? `${count} venue` : "Segera"
  }

  return (
    <div className="pub">
      <TopBar title="Stadione" hideTitleOnDesktop />

      <div className="pub-page">
        {/* HERO: search tool + featured venue */}
        <section className="pub-hero" aria-label="Cari dan booking venue">
          <div className="pub-hero-copy">
            <h1 className="pub-h1">Mau main di mana hari ini?</h1>
            <p className="pub-lead">
              Cari venue, cek jam kosong, dan kunci lapangan tanpa telepon. {totalVenues} venue aktif di {cityLabel}.
            </p>

            <form className="pub-search" action="/venues" method="get" role="search">
              <Search size={18} className="pub-search-icon" aria-hidden="true" />
              <input
                className="pub-search-input"
                id="home-venue-search"
                name="q"
                type="search"
                placeholder="Cari futsal, basket"
                aria-label="Cari venue olahraga"
                autoComplete="off"
              />
              <button className="pub-search-btn" type="submit">Cari venue</button>
            </form>

            <div className="pub-chips" aria-label="Pencarian populer">
              <Link className="pub-chip" href="/venues?q=futsal">Futsal</Link>
              <Link className="pub-chip" href={`/venues?q=${encodeURIComponent("mini soccer")}`}>Mini Soccer</Link>
              <Link className="pub-chip" href="/venues?q=basket">Basket</Link>
              <Link className="pub-chip" href="/fitness">Fitness</Link>
              <Link className="pub-chip" href="/academy">Akademi</Link>
            </div>
          </div>

          {featured && (
            <article className="pub-spotlight" aria-label="Venue unggulan">
              <VenueArt sport={featured.sport} seed={featured.slug}>
                <span className="pub-art-tag">{SPORTS[featured.sport].label}</span>
              </VenueArt>
              <div className="pub-spotlight-body">
                <div className="pub-spotlight-kicker">Lapangan terbanyak</div>
                <h2 className="pub-spotlight-name">{featured.name}</h2>
                <div className="pub-spotlight-meta">
                  <span className="pub-meta-item">
                    <MapPin size={13} aria-hidden="true" />
                    {featured.city || "Indonesia"}
                  </span>
                  <span className="pub-meta-item">{featured.courtCount} lapangan</span>
                </div>
                <div className="pub-spotlight-foot">
                  <div className="pub-price">
                    {featured.minPrice !== undefined ? (
                      <>
                        <span className="pub-price-label">Mulai dari</span>
                        <strong>
                          {formatRupiah(featured.minPrice)} <em>/jam</em>
                        </strong>
                      </>
                    ) : (
                      <>
                        <span className="pub-price-label">Harga</span>
                        <strong>Cek di venue</strong>
                      </>
                    )}
                  </div>
                  <div className="pub-spotlight-actions">
                    <Link className="pub-btn pub-btn-primary" href={`/venue/${featured.slug}`}>
                      Lihat jadwal
                    </Link>
                    <Link className="pub-btn" href={`/booking?venue=${encodeURIComponent(featured.slug)}`}>
                      Booking
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          )}
        </section>

        {/* SPORTS */}
        <section className="pub-section" aria-labelledby="pub-sports-title">
          <div className="pub-section-head">
            <h2 className="pub-h2" id="pub-sports-title">Cabang olahraga</h2>
            <Link className="pub-more" href="/venues">
              Semua venue <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <div className="pub-sports">
            {SPORT_TILES.map((item) => (
              <Link key={item.key} className="pub-sport-tile" href={item.href}>
                <VenueArt sport={item.key} seed={item.key} />
                <span className="pub-sport-tile-body">
                  <span className="pub-sport-name">{item.label}</span>
                  <span className="pub-sport-count">{tileCount(item.key)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* TOP VENUES */}
        {topVenues.length > 0 && (
          <section className="pub-section" aria-labelledby="pub-venues-title">
            <div className="pub-section-head">
              <h2 className="pub-h2" id="pub-venues-title">Venue pilihan</h2>
              <Link className="pub-more" href="/venues">
                Semua venue <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="pub-venues">
              {topVenues.map((venue) => (
                <PublicVenueCard key={venue.id} venue={venue} />
              ))}
            </div>
          </section>
        )}

        {/* STEPS */}
        <section className="pub-section" aria-labelledby="pub-steps-title">
          <h2 className="pub-h2" id="pub-steps-title">Cara booking</h2>
          <ol className="pub-steps">
            <li className="pub-step">
              <div className="pub-step-num">01</div>
              <h3>Pilih venue</h3>
              <p>{totalVenues} venue aktif dengan {totalCourts} lapangan. Saring lewat pencarian atau cabang olahraga.</p>
            </li>
            <li className="pub-step">
              <div className="pub-step-num">02</div>
              <h3>Pilih tanggal dan jam</h3>
              <p>Slot yang sudah terisi langsung ditandai, harga per jam tampil sebelum kamu bayar.</p>
            </li>
            <li className="pub-step">
              <div className="pub-step-num">03</div>
              <h3>Bayar lewat DOKU</h3>
              <p>VA, QRIS, e-wallet, atau transfer bank. Booking aktif setelah pembayaran terkonfirmasi.</p>
            </li>
          </ol>
        </section>
      </div>
    </div>
  )
}
