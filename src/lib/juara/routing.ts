/** Host routing for the B2B executive suite. Leaves admin/pos untouched. */

export function isJuaraProtected(pathname: string): boolean {
  if (!pathname.startsWith("/juara")) return false
  if (pathname === "/juara/login" || pathname.startsWith("/juara/login/")) return false
  if (pathname === "/juara/signup" || pathname.startsWith("/juara/signup/")) return false
  if (pathname.startsWith("/juara/auth/")) return false
  if (pathname === "/juara/forgot" || pathname === "/juara/reset") return false
  if (pathname === "/juara/welcome") return false
  return true
}

export function resolveJuaraPath(host: string, pathname: string): string | null {
  const normalizedHost = host.toLowerCase().split(":")[0]
  if (normalizedHost.startsWith("admin.") || normalizedHost.startsWith("pos.")) {
    return null
  }
  if (pathname === "/juara" || pathname.startsWith("/juara/")) {
    return pathname
  }
  if (normalizedHost.startsWith("juara.")) {
    return pathname === "/" ? "/juara/" : `/juara${pathname}`
  }
  return null
}

export const JUARA_LEGACY_HOST = "juara.stadione.pro"
export const JUARA_CANONICAL_ORIGIN = "https://stadione.pro"

/**
 * Alamat lama juara.stadione.pro dialihkan ke stadione.pro/juara/<jalur>.
 * Mengembalikan URL tujuan, atau null bila host bukan alamat lama.
 */
export function legacyJuaraRedirect(host: string, pathname: string, search = ""): string | null {
  const normalizedHost = host.toLowerCase().split(":")[0].replace(/\.$/, "")
  if (normalizedHost !== JUARA_LEGACY_HOST) return null
  const rest = pathname === "/" ? "" : pathname === "/juara" || pathname.startsWith("/juara/")
    ? pathname.slice("/juara".length)
    : pathname
  return `${JUARA_CANONICAL_ORIGIN}/juara${rest}${search}`
}

/** Hanya izinkan tujuan di dalam /juara (cegah open redirect). */
export function safeJuaraNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/juara") || next.startsWith("//") || next.includes("\\")) return "/juara"
  if (next === "/juara/login" || next === "/juara/signup") return "/juara"
  return next
}
