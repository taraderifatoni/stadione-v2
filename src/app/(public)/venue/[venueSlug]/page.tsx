"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { TopBar } from "@/components/shared/TopBar"
import { C } from "@/lib/design"
import { SPORTS, VenueArt, classifyVenue, formatRupiah } from "@/lib/sport-art"
import { firstVisitConfig, venueProfile } from "@/lib/first-visit"
import { startLabel } from "@/lib/academy-enroll"
import { ChevronLeft, MapPin, Clock, Phone, Calendar, Dumbbell, GraduationCap, ChevronRight } from "lucide-react"

const COURT_LABEL: Record<string, string> = { futsal: "Futsal", basketball: "Basket", badminton: "Badminton", soccer: "Mini Soccer", tennis: "Tenis", volleyball: "Voli" }

/** Foto venue berwarna: pakai foto unggahan venue bila ada, kalau tidak foto lapangan bawaan Stadione. */
function heroPhoto(venue: any, sport: string): string | null {
  const photos = typeof venue.photos === "string" ? safeParse(venue.photos) : venue.photos
  if (Array.isArray(photos) && typeof photos[0] === "string" && photos[0]) return photos[0]
  if (sport === "futsal" || sport === "soccer") return "/photos/p0.jpg"
  if (sport === "basket") return "/photos/p1.jpg"
  return null // fitness, akademi, umum: pakai ilustrasi berwarna, bukan foto lapangan yang tidak cocok
}

/** Foto tambahan (setelah foto utama) untuk galeri kecil. */
function morePhotos(venue: any): string[] {
  const photos = typeof venue.photos === "string" ? safeParse(venue.photos) : venue.photos
  return Array.isArray(photos) ? photos.slice(1).filter((x): x is string => typeof x === "string" && !!x).slice(0, 4) : []
}

function safeParse(v: string): unknown {
  try { return JSON.parse(v) } catch { return [] }
}

/** Jam buka hanya ditampilkan bila venue benar-benar mengisinya (bentuk {open, close}). */
function openingHours(venue: any): string | null {
  const h = typeof venue.operating_hours === "string" ? safeParse(venue.operating_hours) : venue.operating_hours
  if (h && typeof h === "object" && !Array.isArray(h)) {
    const o = (h as any).open, c = (h as any).close
    if (typeof o === "string" && typeof c === "string") return `${o} - ${c}`
  }
  return null
}

export default function VenuePublicPage() {
  const { venueSlug } = useParams<{ venueSlug: string }>()
  const [venue, setVenue] = useState<any>(null)
  const [missing, setMissing] = useState(false)
  const [courts, setCourts] = useState<any[]>([])
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [bookable, setBookable] = useState<boolean | null>(null)
  const [hasMembership, setHasMembership] = useState(false)
  const [hasAcademy, setHasAcademy] = useState(false)
  const [about, setAbout] = useState("")
  const [programs, setPrograms] = useState<any[]>([])
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    fetch("/api/booking/venues").then((r) => r.json()).then((d) => setBookable((d.venues || []).some((v: { slug: string }) => v.slug === venueSlug))).catch(() => setBookable(false))
  }, [venueSlug])

  useEffect(() => {
    supabase.from("venues").select("*").eq("slug", venueSlug).single().then(({ data }) => {
      if (!data) { setMissing(true); return }
      setVenue(data)
      const domains = typeof data.active_domains === "string" ? JSON.parse(data.active_domains) : (data.active_domains || [])
      setHasMembership(domains.includes("membership") || domains.includes("fitness"))
      setHasAcademy(domains.includes("academy"))
      if (domains.includes("academy")) {
        supabase.from("academies").select("id, interest_only, description").eq("venue_id", data.id).then(({ data: a }) => {
          setAbout((a || []).map((x: any) => x.description).find(Boolean) || "")
          const ids = (a || []).map((x: any) => x.id)
          if (!ids.length) return
          supabase.from("programs").select("id, name, price, price_on_request, duration_text, start_date, description").in("academy_id", ids).eq("is_active", true).then(({ data: p }) => setPrograms(p || []))
        })
      }
      supabase.from("courts").select("*").eq("venue_id", data.id).eq("is_active", true).then(({ data: c }) => {
        const list = c || []
        setCourts(list)
        if (list.length === 0) return
        supabase.from("pricing_rules").select("court_id, base_price").eq("is_active", true).in("court_id", list.map((x: any) => x.id)).then(({ data: p }) => {
          const min: Record<string, number> = {}
          for (const r of p || []) {
            const price = Number(r.base_price)
            if (Number.isFinite(price) && (min[r.court_id] === undefined || price < min[r.court_id])) min[r.court_id] = price
          }
          setPrices(min)
        })
      })
    })
  }, [venueSlug])

  const back = <ChevronLeft size={20} color={C.text} onClick={() => router.back()} style={{ cursor: "pointer" }} />

  if (missing) {
    return (
      <div className="pub">
        <TopBar title="Venue" left={back} mobileOnly />
        <div className="pub-page"><div className="pub-empty"><h2>Venue tidak ditemukan</h2><p>Halaman ini mungkin sudah pindah. Lihat venue lain yang siap dibooking.</p><div className="pub-empty-actions"><Link className="pub-btn pub-btn-primary" href="/venues">Lihat semua venue</Link></div></div></div>
      </div>
    )
  }

  if (!venue) {
    return (
      <div className="pub">
        <TopBar title="Venue" left={back} mobileOnly />
        <div className="pub-page"><div className="pub-vd-hero pub-skeleton" /></div>
      </div>
    )
  }

  const sportKey = classifyVenue(venue)
  const sport = SPORTS[sportKey]
  const photo = heroPhoto(venue, sportKey)
  const hours = openingHours(venue)
  const profile = venueProfile(venueSlug)
  // harga isian venue yang belum dikonfirmasi tidak ditampilkan
  const priceValues = bookable ? Object.values(prices) : []
  const minPrice = priceValues.length ? Math.min(...priceValues) : undefined

  return (
    <div className="pub">
      <TopBar title={venue.name || "Venue"} sub={venue.city} left={back} mobileOnly />
      <div className="pub-page">
        <div className="pub-vd-hero">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={venue.name || "Foto venue"} width={768} height={427} />
          ) : (
            <VenueArt sport={sportKey} seed={venue.slug} style={{ position: "absolute", inset: 0 }} />
          )}
          <div className="pub-vd-shade" aria-hidden="true" />
          <span className="pub-art-tag">{sport.label}</span>
          <div className="pub-vd-title">
            <h1>{venue.name}</h1>
            <p><MapPin size={14} aria-hidden="true" />{venue.city || "Indonesia"}{firstVisitConfig(venueSlug)?.womenOnly ? " · Khusus perempuan" : ""}</p>
          </div>
        </div>

        <div className="pub-vd-bar">
          <div className="pub-price">
            {minPrice !== undefined ? (
              <>
                <span className="pub-price-label">Mulai dari</span>
                <strong>{formatRupiah(minPrice)} <em>/jam</em></strong>
              </>
            ) : bookable === false ? (
              <span className="pub-price-label">{firstVisitConfig(venueSlug) ? "Kunjungan pertama bisa diajukan di sini, konfirmasi dan pembayaran di tempatnya" : hasAcademy ? "Lihat program dan daftar di halaman Akademi" : "Venue ini belum menerima booking online"}</span>
            ) : (
              <span className="pub-price-label">Cek jadwal dan harga di halaman booking</span>
            )}
          </div>
        </div>

        {morePhotos(venue).length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(morePhotos(venue).length, 3)}, 1fr)`, gap: 8, margin: "0 0 12px" }} aria-label="Galeri foto">
            {morePhotos(venue).map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt={`${venue.name} - suasana`} loading="lazy" style={{ width: "100%", aspectRatio: profile?.portraitGallery ? "3 / 4" : morePhotos(venue).length === 1 ? "16 / 9" : "4 / 3", objectFit: "cover", objectPosition: profile?.portraitGallery ? "50% 50%" : "50% 85%", borderRadius: 12 }} />
            ))}
          </div>
        )}

        <div className="pub-vd-actions">
          {courts.length > 0 && bookable && (
            <button type="button" className="pub-btn pub-btn-primary" onClick={() => router.push(`/booking?venue=${encodeURIComponent(venueSlug)}`)}>
              <Calendar size={16} aria-hidden="true" />Booking lapangan
            </button>
          )}
          {firstVisitConfig(venueSlug) && (
            <Link className="pub-btn pub-btn-primary" style={{ width: "100%", justifyContent: "center", flex: "1 1 100%" }} href={`/venue/${encodeURIComponent(venueSlug)}/kunjungan`}>
              <Calendar size={16} aria-hidden="true" />Booking kunjungan pertama
            </Link>
          )}
          {bookable === false && !firstVisitConfig(venueSlug) && !hasAcademy && !hasMembership && (
            <Link className="pub-btn pub-btn-primary" href="/mitra/venue">Klaim venue ini</Link>
          )}
          {hasMembership && !firstVisitConfig(venueSlug) && (
            <button type="button" className="pub-btn" onClick={() => router.push("/fitness")}>
              <Dumbbell size={16} aria-hidden="true" />Membership
            </button>
          )}
          {hasAcademy && (
            <button type="button" className={hasAcademy && bookable === false ? "pub-btn pub-btn-primary" : "pub-btn"} onClick={() => router.push("/academy")}>
              <GraduationCap size={16} aria-hidden="true" />{programs.some((x: any) => x.price_on_request) ? "Chat admin untuk biaya" : programs.length ? "Lihat program" : "Akademi"}
            </button>
          )}
        </div>

        {(about || profile?.about) && <p style={{ margin: "0 0 14px", fontSize: 15, lineHeight: 1.6, opacity: 0.9 }}>{about || profile?.about}</p>}

        {profile && (
          <>
            <ul className="pub-ac-facts" aria-label="Keunggulan" style={{ margin: "0 0 18px" }}>{profile.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
            <section className="pub-vd-card" aria-label="Pilihan program">
              <h2>Pilih cara bergerakmu</h2>
              {profile.programs.map((pr) => (
                <div key={pr.name} style={{ marginBottom: 10 }}>
                  <strong>{pr.name}</strong>
                  <p style={{ margin: "4px 0 0", opacity: 0.8, fontSize: 14 }}>{pr.text}</p>
                </div>
              ))}
            </section>
            <section className="pub-vd-card" aria-label="Harga acuan">
              <h2>Harga acuan</h2>
              {profile.packages.map((pk) => (
                <div key={pk.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
                  <div><strong>{pk.name}</strong>{pk.note && <p style={{ margin: "2px 0 0", opacity: 0.8, fontSize: 13 }}>{pk.note}</p>}</div>
                  <strong style={{ whiteSpace: "nowrap" }}>{pk.price}</strong>
                </div>
              ))}
              <p style={{ margin: "6px 0 0", opacity: 0.7, fontSize: 12 }}>{profile.packagesNote}</p>
            </section>
          </>
        )}

        {programs.length > 0 && (
          <section className="pub-vd-card" aria-label="Program akademi">
            <h2>Program</h2>
            {programs.map((pr: any) => (
              <div key={pr.id} style={{ marginBottom: 8 }}>
                <strong>{pr.name}</strong>
                <p style={{ margin: "4px 0 0" }}>{startLabel(pr.start_date) ? `${startLabel(pr.start_date)} · ` : ""}{pr.duration_text ? `${pr.duration_text} · ` : ""}{pr.price_on_request ? "Biaya menyesuaikan usia, tanya admin lewat chat" : Number(pr.price) > 0 ? formatRupiah(Number(pr.price)) : "Gratis"}</p>
                {pr.description && <p style={{ margin: "6px 0 0", opacity: 0.8, fontSize: 14 }}>{pr.description}</p>}
              </div>
            ))}
          </section>
        )}

        {(venue.address || hours || venue.phone) && (
        <section className="pub-vd-card" aria-label="Informasi venue">
          <h2>Info venue</h2>
          <ul>
            {venue.address && <li><MapPin size={16} aria-hidden="true" /><span>{venue.address}</span></li>}
            {hours && <li><Clock size={16} aria-hidden="true" /><span>{hours}</span></li>}
            {venue.phone && <li><Phone size={16} aria-hidden="true" /><a href={`tel:${String(venue.phone).replace(/[^\d+]/g, "")}`}>{venue.phone}</a></li>}
          </ul>
        </section>
        )}

        {courts.length > 0 && (
          <section className="pub-vd-courts" aria-label="Pilihan lapangan">
            <h2>{bookable ? "Pilih lapangan" : "Lapangan"}</h2>
            {courts.map((c: any) => (
              <Link key={c.id} href={bookable ? `/booking?venue=${encodeURIComponent(venueSlug)}&court=${c.id}` : "/mitra/venue"} className="pub-vd-court">
                <div>
                  <strong>{c.name}</strong>
                  <span>{COURT_LABEL[c.court_type] || c.court_type}</span>
                </div>
                <div className="pub-vd-court-go">
                  {bookable && prices[c.id] !== undefined && <span>{formatRupiah(prices[c.id])} <em>/jam</em></span>}
                  <ChevronRight size={16} aria-hidden="true" />
                </div>
              </Link>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
