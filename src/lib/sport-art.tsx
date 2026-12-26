import type { CSSProperties, ReactNode } from "react"

/** Sport buckets used for the visual tiles, art and venue filtering on public pages. */
export type SportKey = "futsal" | "soccer" | "basket" | "gym" | "academy" | "general"

export type SportMeta = {
  key: SportKey
  label: string
  /** Query value for `/venues?q=` when the tile browses venues. */
  query?: string
  /** Direct destination when the tile opens a dedicated module instead of the venue list. */
  href?: string
  /** Keyword list folded into venue search so `?q=fitness` or `?q=mini+soccer` matches. */
  keywords: string
  from: string
  to: string
  line: string
}

export const SPORTS: Record<SportKey, SportMeta> = {
  futsal: {
    key: "futsal",
    label: "Futsal",
    query: "futsal",
    keywords: "futsal",
    from: "#14513E",
    to: "#07241C",
    line: "#CFF5E3",
  },
  soccer: {
    key: "soccer",
    label: "Mini Soccer",
    query: "mini soccer",
    keywords: "mini soccer soccer sepak bola football",
    from: "#123C63",
    to: "#071B2E",
    line: "#D6ECFF",
  },
  basket: {
    key: "basket",
    label: "Basket",
    query: "basket",
    keywords: "basket bola basket",
    from: "#7A3010",
    to: "#351306",
    line: "#FFE2CC",
  },
  gym: {
    key: "gym",
    label: "Fitness",
    href: "/fitness",
    keywords: "fitness gym membership",
    from: "#7C1230",
    to: "#3B0716",
    line: "#FFD9E1",
  },
  academy: {
    key: "academy",
    label: "Akademi",
    href: "/academy",
    keywords: "akademi academy program",
    from: "#6A4A0E",
    to: "#2D1E04",
    line: "#FFE9BD",
  },
  general: {
    key: "general",
    label: "Venue",
    keywords: "",
    from: "#2B2722",
    to: "#15130F",
    line: "#E9E1CF",
  },
}

export type VenueLike = {
  name?: string | null
  city?: string | null
  slug?: string | null
  active_domains?: unknown
}

function domainList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string")
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []
    } catch {
      return []
    }
  }
  return []
}

/** Derive the primary sport of a venue from its name, then its active domains. */
export function classifyVenue(venue: VenueLike): SportKey {
  const name = (venue.name || "").toLowerCase()
  // Akademi murni (tanpa lapangan yang bisa dibooking) tampil sebagai akademi, walau namanya memuat "football".
  const doms = domainList(venue.active_domains)
  if (doms.includes("academy") && !doms.includes("booking")) return "academy"
  if (/futsal/.test(name)) return "futsal"
  if (/basket/.test(name)) return "basket"
  if (/soccer|sepak ?bola|football|mini ?soccer/.test(name)) return "soccer"
  if (/\bgym\b|fitness/.test(name)) return "gym"
  const domains = domainList(venue.active_domains)
  // Domain-only venues (no sport cue in the name) stay neutral instead of guessing a sport.
  if (domains.includes("membership")) return "gym"
  if (domains.includes("academy")) return "academy"
  return "general"
}

/** Case-insensitive match across venue name, city, slug, module labels and sport keywords. */
export function matchesVenueQuery(venue: VenueLike, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return true
  const sport = SPORTS[classifyVenue(venue)]
  const domains = domainList(venue.active_domains)
  const domainWords = [
    domains.includes("booking") ? "booking lapangan" : "",
    domains.includes("membership") ? "membership fitness gym" : "",
    domains.includes("academy") ? "academy akademi" : "",
  ].join(" ")
  const haystack = [venue.name || "", venue.city || "", venue.slug || "", sport.label, sport.keywords, domainWords]
    .join(" ")
    .toLowerCase()
  return q.split(/\s+/).every((token) => haystack.includes(token))
}

export function formatRupiah(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`
}

function hashSeed(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) % 360
  return h
}

function SportLines({ sport }: { sport: SportKey }) {
  if (sport === "basket") {
    return (
      <>
        <rect x="22" y="18" width="276" height="144" rx="3" />
        <line x1="160" y1="18" x2="160" y2="162" />
        <circle cx="160" cy="90" r="22" />
        <path d="M22 44 A 104 104 0 0 1 22 136" />
        <path d="M298 44 A 104 104 0 0 0 298 136" />
        <rect x="22" y="64" width="48" height="52" />
        <rect x="250" y="64" width="48" height="52" />
        <circle cx="54" cy="90" r="6" />
        <circle cx="266" cy="90" r="6" />
      </>
    )
  }
  if (sport === "gym") {
    return (
      <g transform="rotate(-10 160 90)">
        <line x1="46" y1="90" x2="274" y2="90" strokeWidth="5" />
        <rect x="66" y="56" width="12" height="68" rx="4" />
        <rect x="84" y="68" width="9" height="44" rx="3" />
        <rect x="242" y="56" width="12" height="68" rx="4" />
        <rect x="227" y="68" width="9" height="44" rx="3" />
        <circle cx="110" cy="90" r="5" />
        <circle cx="210" cy="90" r="5" />
        <path d="M22 138 H 298" strokeDasharray="4 8" />
      </g>
    )
  }
  if (sport === "academy") {
    return (
      <>
        <path d="M22 142 H 298" />
        <path d="M96 142 L 110 84 L 124 142" />
        <path d="M150 142 L 168 58 L 186 142" />
        <path d="M214 142 L 228 96 L 242 142" />
        <circle cx="252" cy="58" r="11" />
        <path d="M240 58 H 264" />
        <path d="M22 30 Q 160 6 298 30" strokeDasharray="3 9" />
      </>
    )
  }
  if (sport === "general") {
    return (
      <>
        <circle cx="160" cy="90" r="56" />
        <circle cx="160" cy="90" r="16" />
        <line x1="22" y1="90" x2="298" y2="90" />
        <line x1="160" y1="18" x2="160" y2="162" />
      </>
    )
  }
  // futsal & mini soccer share the pitch geometry
  return (
    <>
      <rect x="22" y="18" width="276" height="144" rx="3" />
      <line x1="160" y1="18" x2="160" y2="162" />
      <circle cx="160" cy="90" r="26" />
      <rect x="22" y="54" width="40" height="72" />
      <rect x="258" y="54" width="40" height="72" />
      <rect x="10" y="74" width="12" height="32" />
      <rect x="298" y="74" width="12" height="32" />
    </>
  )
}

/**
 * Deterministic, asset-free court art for venues/categories.
 * No venue photos exist yet (`venues.photos` is empty), so the tile carries a
 * sport-specific field drawing over a tinted gradient instead of a generic icon.
 */
export function VenueArt({
  sport,
  seed = "",
  className = "",
  style,
  children,
}: {
  sport: SportKey
  seed?: string
  className?: string
  style?: CSSProperties
  children?: ReactNode
}) {
  const meta = SPORTS[sport]
  const angle = 120 + (hashSeed(seed || sport) % 4) * 35
  return (
    <div
      className={`pub-art ${className}`.trim()}
      aria-hidden="true"
      data-sport={sport}
      style={{
        background: `radial-gradient(120% 120% at 12% 0%, ${meta.from} 0%, ${meta.to} 62%), linear-gradient(${angle}deg, ${meta.from}, ${meta.to})`,
        ...style,
      }}
    >
      <svg className="pub-art-svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" focusable="false">
        <g fill="none" stroke={meta.line} strokeOpacity="0.34" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <SportLines sport={sport} />
        </g>
      </svg>
      {children}
    </div>
  )
}
