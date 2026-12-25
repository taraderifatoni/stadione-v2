/**
 * Host classification for the 3-subdomain architecture (public / admin / pos).
 * Pure and dependency-free so it can be unit tested with `node --test`.
 *
 * Security: admin and POS are only served on their exact hosts. Any other host
 * (stadione.pro, www, a raw IP such as 31.97.49.146:3000, or a spoofed Host
 * header like admin.evil.com) is treated as public and cannot reach /admin or /pos.
 */

export const ADMIN_HOST = "admin.stadione.pro"
export const POS_HOST = "pos.stadione.pro"

/** Hosts on which public visitors get a friendly redirect instead of a 404. */
const PUBLIC_HOSTS = new Set(["stadione.pro", "www.stadione.pro"])

export type HostKind = "public" | "admin" | "pos"

export function normalizeHost(host: string | null | undefined): string {
  return (host ?? "").trim().toLowerCase().split(":")[0].replace(/\.$/, "")
}

export function classifyHost(host: string | null | undefined): HostKind {
  const h = normalizeHost(host)
  // Local development: admin.localhost:3000 / pos.localhost:3000
  if (h === ADMIN_HOST || h === "admin.localhost") return "admin"
  if (h === POS_HOST || h === "pos.localhost") return "pos"
  return "public"
}

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + "/")
}

export type PublicGuardResult =
  | { action: "next" }
  | { action: "redirect"; location: string }
  | { action: "not_found" }

/**
 * Decide what a request on a public host does with /admin and /pos paths.
 * Known public domains redirect to the right subdomain; unknown hosts
 * (raw IP, direct port access, spoofed Host) get a 404.
 */
export function guardPublicHost(host: string | null | undefined, pathname: string, search = ""): PublicGuardResult {
  const target = isUnder(pathname, "/admin") ? ADMIN_HOST : isUnder(pathname, "/pos") ? POS_HOST : null
  if (!target) return { action: "next" }
  if (!PUBLIC_HOSTS.has(normalizeHost(host))) return { action: "not_found" }
  return { action: "redirect", location: `https://${target}${pathname}${search}` }
}

/** Path di host admin yang tetap dilayani apa adanya (bukan diberi awalan /admin). */
export const ADMIN_HOST_PASSTHROUGH = ["/merch/admin", "/merch/my"] as const

/**
 * Path internal untuk request di host admin, atau null jika path dilayani apa adanya.
 * Dipakai proxy agar setiap tautan menu admin menuju halaman yang ada.
 */
export function adminHostRewrite(pathname: string): string | null {
  if (pathname.startsWith("/admin")) return null
  if (pathname === "/login" || pathname === "/register" || pathname === "/notifications") return null
  if (ADMIN_HOST_PASSTHROUGH.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null
  return "/admin" + pathname
}
