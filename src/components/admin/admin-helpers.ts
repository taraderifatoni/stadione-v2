export interface AdminPageMeta {
  title: string
  subtitle: string
}

export interface StatusMeta {
  label: string
  bg: string
  color: string
}

export function normalizeAdminPath(pathname: string | null | undefined): string {
  if (!pathname) return "/admin/dashboard"
  const clean = pathname.replace(/\/+$/, "") || "/"
  if (clean === "/") return "/admin/dashboard"
  if (clean === "/admin") return "/admin/dashboard"
  if (clean.startsWith("/admin/")) return clean
  return `/admin${clean}`
}

export function isWorkspacePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    pathname === "/admin/w" ||
    pathname.startsWith("/admin/w/") ||
    pathname === "/w" ||
    pathname.startsWith("/w/")
  )
}

export function isCmsPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    pathname === "/admin/cms" ||
    pathname.startsWith("/admin/cms/") ||
    pathname === "/cms" ||
    pathname.startsWith("/cms/")
  )
}

export function isAdminNavActive(pathname: string | null | undefined, href: string): boolean {
  const current = normalizeAdminPath(pathname)
  const target = normalizeAdminPath(href)
  if (target === "/admin/dashboard" || target === "/admin/merch/admin") {
    return current === target
  }
  return current === target || current.startsWith(`${target}/`)
}

export function isWorkspaceNavActive(
  pathname: string | null | undefined,
  slug: string,
  section?: string
): boolean {
  const current = normalizeAdminPath(pathname)
  const base = `/admin/w/${slug}`
  if (!section) {
    return current === base
  }
  const target = `${base}/${section}`
  return current === target || current.startsWith(`${target}/`)
}

export function buildWorkspaceHref(slug: string, section?: string): string {
  const safeSlug = encodeURIComponent(slug.trim())
  if (!section) return `/admin/w/${safeSlug}`
  return `/admin/w/${safeSlug}/${section.replace(/^\/+/, "")}`
}

const ADMIN_PAGE_META: Record<string, AdminPageMeta> = {
  "/admin/dashboard": { title: "Beranda Admin", subtitle: "Admin Platform" },
  "/admin/venues": { title: "Kelola Venue", subtitle: "Daftar venue terdaftar" },
  "/admin/venue-applications": { title: "Pengajuan Venue", subtitle: "Persetujuan pengelola baru" },
  "/admin/bookings": { title: "Semua Booking", subtitle: "Admin Platform" },
  "/admin/members": { title: "Semua Member", subtitle: "Admin Platform" },
  "/admin/academy": { title: "Semua Akademi", subtitle: "Admin Platform" },
  "/admin/reports": { title: "Laporan & Analitik", subtitle: "Ringkasan platform" },
  "/admin/discounts": { title: "Promo platform", subtitle: "Ditanggung Stadione atau dibagi dengan mitra" },
  "/admin/venue-promos": { title: "Promo mitra", subtitle: "Promo yang ditanggung venue" },
  "/admin/customers": { title: "Pelanggan", subtitle: "Pemesan lapangan dan member" },
  "/admin/fees": { title: "Biaya Platform", subtitle: "Komisi per transaksi" },
  "/admin/users": { title: "Kelola Pengguna", subtitle: "Hak akses venue" },
  "/admin/cs": { title: "Kotak masuk bantuan", subtitle: "Pertanyaan dan kendala pelanggan" },
  "/admin/kendala/venue": { title: "Kendala Venue", subtitle: "Masalah booking dan venue" },
  "/admin/kendala/merch": { title: "Kendala Merch", subtitle: "Masalah pesanan jersey" },
  "/admin/settings": { title: "Pengumuman", subtitle: "Kabar untuk pengelola venue" },
}

export function getAdminPageMeta(pathname: string | null | undefined): AdminPageMeta {
  const normalized = normalizeAdminPath(pathname)
  if (ADMIN_PAGE_META[normalized]) return ADMIN_PAGE_META[normalized]
  const match = Object.keys(ADMIN_PAGE_META).find((key) => normalized.startsWith(`${key}/`))
  return match ? ADMIN_PAGE_META[match] : { title: "Admin Stadione", subtitle: "Admin Platform" }
}

const ROLE_LABELS: Record<string, string> = {
  platform_admin: "Admin Platform",
  super_admin: "Admin Platform",
  owner: "Pemilik",
  manager: "Manajer",
  staff: "Staf",
  coach: "Pelatih",
}

export function formatRoleLabel(role?: string | null, isPlatformAdmin = false): string {
  const key = (role || "").trim().toLowerCase()
  if (key && ROLE_LABELS[key]) return ROLE_LABELS[key]
  if (isPlatformAdmin) return "Admin Platform"
  return key ? key.charAt(0).toUpperCase() + key.slice(1) : "Pengelola"
}

const STATUS_MAP: Record<string, StatusMeta> = {
  active: { label: "Aktif", bg: "#1B3A1D", color: "#4CAF50" },
  confirmed: { label: "Dikonfirmasi", bg: "#1B3A1D", color: "#4CAF50" },
  completed: { label: "Selesai", bg: "#1B3A1D", color: "#4CAF50" },
  approved: { label: "Disetujui", bg: "#1B3A1D", color: "#4CAF50" },
  published: { label: "Terbit", bg: "#1B3A1D", color: "#4CAF50" },
  paid: { label: "Dibayar", bg: "#1B3A1D", color: "#4CAF50" },
  pending: { label: "Menunggu", bg: "#3A2200", color: "#FFB300" },
  draft: { label: "Draf", bg: "#26262A", color: "#C9C8CE" },
  inactive: { label: "Nonaktif", bg: "#26262A", color: "#9A99A1" },
  expired: { label: "Kedaluwarsa", bg: "#3A1515", color: "#F97066" },
  cancelled: { label: "Dibatalkan", bg: "#3A1515", color: "#F97066" },
  rejected: { label: "Ditolak", bg: "#3A1515", color: "#F97066" },
}

export function formatStatusMeta(status?: string | null): StatusMeta {
  const key = (status || "").trim().toLowerCase()
  if (STATUS_MAP[key]) return STATUS_MAP[key]
  return {
    label: key ? key.charAt(0).toUpperCase() + key.slice(1) : "Tidak diketahui",
    bg: "#26262A",
    color: "#C9C8CE",
  }
}

const DOMAIN_LABELS: Record<string, string> = {
  booking: "Booking",
  membership: "Membership",
  fitness: "Fitness",
  academy: "Akademi",
  pos: "Kasir",
}

export function formatDomainLabel(domain: string): string {
  const key = domain.trim().toLowerCase()
  return DOMAIN_LABELS[key] || domain
}

export function parseActiveDomains(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const cleaned = raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    return cleaned.length > 0 ? cleaned : ["booking"]
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        return cleaned.length > 0 ? cleaned : ["booking"]
      }
    } catch {
      return ["booking"]
    }
  }
  return ["booking"]
}

export function formatRupiah(value: unknown): string {
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) return "Rp 0"
  return `Rp ${Math.round(num).toLocaleString("id-ID")}`
}

export function formatRupiahCompact(value: unknown): string {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return "Rp 0"
  if (num >= 1_000_000_000) {
    const m = num / 1_000_000_000
    return `Rp ${m.toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`
  }
  if (num >= 1_000_000) {
    const jt = num / 1_000_000
    return `Rp ${jt.toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`
  }
  if (num >= 10_000) {
    return `Rp ${Math.round(num / 1000).toLocaleString("id-ID")} rb`
  }
  return formatRupiah(num)
}

export function formatShortTime(timeStr?: string | null): string {
  if (!timeStr) return "-"
  const trimmed = timeStr.trim()
  if (trimmed.length >= 5 && trimmed.includes(":")) {
    return trimmed.slice(0, 5)
  }
  return trimmed
}

export function formatDateId(dateStr?: string | null): string {
  if (!dateStr) return "-"
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) return "-"
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export interface VenueListItem {
  id: string
  name?: string | null
  city?: string | null
  slug?: string | null
  status?: string | null
  active_domains?: unknown
  courts_count?: number
  bookings_today?: number
}

export function filterVenues<T extends VenueListItem>(venues: T[], query: string): T[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return venues
  return venues.filter((venue) => {
    const haystack = [venue.name, venue.city, venue.slug]
      .filter((v): v is string => typeof v === "string")
      .join(" ")
      .toLowerCase()
    return haystack.includes(needle)
  })
}

export function formatBenefitsForInput(raw: unknown): string {
  if (!raw) return ""
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === "string") return item.trim()
        if (item && typeof item === "object" && "label" in item) {
          return String((item as { label: unknown }).label || "").trim()
        }
        return ""
      })
      .filter(Boolean)
      .join("\n")
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim()
    if (!trimmed || trimmed === "{}" || trimmed === "[]") return ""
    try {
      const parsed = JSON.parse(trimmed)
      return formatBenefitsForInput(parsed)
    } catch {
      return trimmed
    }
  }
  if (typeof raw === "object") {
    const entries = Object.entries(raw as Record<string, unknown>)
    return entries
      .filter(([, val]) => Boolean(val))
      .map(([key, val]) => (val === true ? key.replace(/_/g, " ") : `${key.replace(/_/g, " ")}: ${val}`))
      .join("\n")
  }
  return ""
}

export function parseBenefitsInput(input: string): string[] | Record<string, unknown> {
  const trimmed = input.trim()
  if (!trimmed) return []
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean)
      }
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>
      }
    } catch {
      // Jatuh ke parser teks baris biasa agar tidak pernah crash
    }
  }
  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export const MEMBERSHIP_TIER_OPTIONS = [
  { value: 1, label: "Tingkat 1 — Dasar" },
  { value: 2, label: "Tingkat 2 — Silver" },
  { value: 3, label: "Tingkat 3 — Gold" },
  { value: 4, label: "Tingkat 4 — Platinum" },
  { value: 5, label: "Tingkat 5 — VIP" },
] as const

const WIB = "Asia/Jakarta"

/** "Jum, 25 Des" dari "2026-12-25". Tanggal diambil sebagai tanggal kalender WIB, bukan UTC. */
export function formatDayShort(dateStr?: string | null): string {
  if (!dateStr) return "-"
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00+07:00`)
  if (Number.isNaN(d.getTime())) return dateStr
  const parts = new Intl.DateTimeFormat("id-ID", { timeZone: WIB, weekday: "short", day: "numeric", month: "short" }).format(d)
  return parts.replace(/\./g, "")
}

/** "09.00" dari "09:00:00". */
export function formatClock(timeStr?: string | null): string {
  if (!timeStr) return "-"
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})/)
  return m ? `${m[1].padStart(2, "0")}.${m[2]}` : timeStr
}

/** "Jum, 25 Des 09.00" */
export function formatDayTime(dateStr?: string | null, timeStr?: string | null): string {
  const day = formatDayShort(dateStr)
  const clock = formatClock(timeStr)
  return timeStr ? `${day} ${clock}` : day
}
