import Link from "next/link"
import { MapPin, ChevronRight } from "lucide-react"
import { SPORTS, VenueArt, formatRupiah } from "@/lib/sport-art"
import type { VenueCardData } from "@/lib/venue-directory"

const DOMAIN_TAGS: { key: string; label: string }[] = [
  { key: "booking", label: "Lapangan" },
  { key: "membership", label: "Fitness" },
  { key: "academy", label: "Akademi" },
]

export function PublicVenueCard({ venue }: { venue: VenueCardData }) {
  const sport = SPORTS[venue.sport]
  const tags = DOMAIN_TAGS.filter((tag) => venue.activeDomains.includes(tag.key))

  return (
    <Link className="pub-venue-card" href={`/venue/${venue.slug}`}>
      <VenueArt sport={venue.sport} seed={venue.slug}>
        <span className="pub-art-tag">{sport.label}</span>
      </VenueArt>
      <div className="pub-venue-body">
        <h3 className="pub-venue-name">{venue.name}</h3>
        <div className="pub-venue-meta">
          <span className="pub-meta-item">
            <MapPin size={12} aria-hidden="true" />
            {venue.city || "Indonesia"}
          </span>
          {venue.courtCount > 0 && <span>{venue.courtCount} lapangan</span>}
        </div>
        {tags.length > 0 && (
          <div className="pub-venue-tags">
            {tags.map((tag) => (
              <span key={tag.key} className="pub-tag">{tag.label}</span>
            ))}
          </div>
        )}
        <div className="pub-venue-foot">
          <div className="pub-price">
            {venue.minPrice !== undefined ? (
              <>
                <span className="pub-price-label">Mulai dari</span>
                <strong>
                  {formatRupiah(venue.minPrice)} <em>/jam</em>
                </strong>
              </>
            ) : (
              <span className="pub-price-label">Harga tampil di halaman venue</span>
            )}
          </div>
          <span className="pub-venue-go">
            Lihat <ChevronRight size={14} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  )
}
