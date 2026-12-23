import Link from "next/link"
import { MapPin } from "lucide-react"
import "./home.css"
import { VenueFilterBar } from "@/components/public/VenueFilterBar"
import { TopBar } from "@/components/shared/TopBar"
import { SPORTS, formatRupiah, type SportKey } from "@/lib/sport-art"
import { articleImage, formatNewsDate, getPublishedArticles } from "@/lib/cms/public-news"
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
  const { venues, totalVenues, bookableVenues, topCities, membershipCount, academyCount } = directory

  const topVenues = venues.filter((v) => v.sport !== "gym" && v.courtCount > 0).sort((a, b) => Number(b.bookable) - Number(a.bookable)).slice(0, 6)
  const news = await getPublishedArticles(3).catch(() => [])

  const cityLabel = topCities.length ? `${topCities.join(", ")} dan sekitarnya` : "seluruh Indonesia"

  function tileCount(key: SportKey): string {
    if (key === "gym") return membershipCount ? `${membershipCount} venue` : "Segera"
    if (key === "academy") return academyCount ? `${academyCount} venue` : "Segera"
    const query = SPORTS[key].query || key
    const count = venues.filter((venue) => matchesDirectoryQuery(venue, query)).length
    return count ? `${count} venue` : "Segera"
  }

  return (
    <div className="bk-home">
      <TopBar title="Stadione" brand="stadione" mobileOnly />

      {/* HERO (kit v3, halaman 09 Beranda): mulai dari pencarian */}
      <section className="bk-hero" aria-labelledby="bk-h1">
        <div className="bk-wrap">
          <p className="bk-kicker">Stadione / Indonesia</p>
          <h1 id="bk-h1" className="bk-h1">
            Saatnya<br />ikut main<span aria-hidden="true">.</span>
          </h1>
          <p className="bk-sub">Cari lapangan, pilih jam, ajak teman satu tim.</p>
        </div>
      </section>

      <div className="bk-wrap">
        <div className="bk-search-wrap">
          <VenueFilterBar cities={directory.cities} values={{ q: "", city: "", sport: "", service: "", max: 0, sort: "", date: "", time: "" }} id="home" />
        </div>
        <div className="bk-chips" aria-label="Pencarian populer">
          {SPORT_TILES.map((item) => (
            <Link key={item.key} className="bk-chip" href={item.href}>
              {item.label}
              <small>{tileCount(item.key)}</small>
            </Link>
          ))}
        </div>

        {topVenues.length > 0 && (
          <section className="bk-section" aria-labelledby="bk-venues-title">
            <div className="bk-head">
              <h2 id="bk-venues-title" className="bk-h2">Pilihan lapangan</h2>
              <Link className="bk-more" href="/venues">Lihat semua &rsaquo;</Link>
            </div>
            <div className="bk-grid">
              {topVenues.map((venue) => (
                <article key={venue.id} className="bk-card">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={venue.sport === "futsal" || venue.sport === "soccer" ? "/photos/p0.jpg" : "/photos/p1.jpg"}
                    alt=""
                    loading="lazy"
                    width={768}
                    height={427}
                  />
                  <div className="bk-card-body">
                    <h3 className="bk-h3">{venue.name}</h3>
                    <p className="bk-meta">
                      <MapPin size={14} aria-hidden="true" />
                      {venue.city || "Indonesia"}
                      {venue.courtCount > 0 ? ` \u00b7 ${venue.courtCount} lapangan` : ""}
                    </p>
                    <p className="bk-price">
                      {venue.minPrice !== undefined ? (
                        <>
                          <strong>{formatRupiah(venue.minPrice)}</strong> <span>/jam</span>
                        </>
                      ) : (
                        <span>Lihat detail venue</span>
                      )}
                    </p>
                    <Link className="bk-btn bk-btn-ink" href={`/venue/${venue.slug}`}>
                      {venue.bookable ? "Pilih jam" : "Lihat venue"}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {news.length > 0 && (
          <section className="bk-section" aria-labelledby="bk-news-title">
            <div className="bk-head">
              <h2 id="bk-news-title" className="bk-h2">Berita</h2>
              <Link className="bk-more" href="/news">Semua berita</Link>
            </div>
            <div className="bk-grid">
              {news.map((article) => {
                const image = articleImage(article)
                return (
                  <article key={article.id} className="bk-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {image ? <img src={image} alt="" loading="lazy" /> : null}
                    <div className="bk-card-body">
                      <h3 className="bk-h3"><Link href={`/news/${article.slug}`} style={{ color: "inherit", textDecoration: "none" }}>{article.title}</Link></h3>
                      <p>{formatNewsDate(article.published_at)}</p>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )}

        <section className="bk-section" aria-labelledby="bk-mitra-title">
          <h2 id="bk-mitra-title" className="bk-h2">Gabung jadi mitra</h2>
          <div className="bk-cta">
            <article className="bk-cta-card">
              <h3 className="bk-h3">Punya lapangan atau gym?</h3>
              <p>Belum punya sistem booking? Daftarkan venue kamu gratis dan terima booking online lewat Stadione.</p>
              <Link className="bk-btn bk-btn-primary" href="/mitra/venue">Daftarkan venue</Link>
            </article>
            <article className="bk-cta-card">
              <h3 className="bk-h3">Pembuat jersey?</h3>
              <p>Jadi mitra produksi StadioneMerch: terima pesanan jersey tim dari komunitas olahraga di seluruh Indonesia.</p>
              <Link className="bk-btn bk-btn-primary" href="/merch/partner">Daftar mitra jersey</Link>
            </article>
          </div>
        </section>

        <section className="bk-section" aria-labelledby="bk-steps-title">
          <h2 id="bk-steps-title" className="bk-h2">Cara booking</h2>
          <ol className="bk-steps">
            <li>
              <b>01</b>
              <h3 className="bk-h3">Pilih venue</h3>
              <p>{totalVenues} venue di {cityLabel}, {bookableVenues} di antaranya bisa dibooking langsung. Saring lewat pencarian atau cabang olahraga.</p>
            </li>
            <li>
              <b>02</b>
              <h3 className="bk-h3">Pilih tanggal dan jam</h3>
              <p>Slot yang sudah terisi langsung ditandai. Harga per jam tampil sebelum kamu bayar.</p>
            </li>
            <li>
              <b>03</b>
              <h3 className="bk-h3">Bayar praktis</h3>
              <p>QRIS, e-wallet, atau transfer bank. Booking aktif setelah pembayaran terkonfirmasi.</p>
            </li>
          </ol>
        </section>
      </div>
    </div>
  )
}
