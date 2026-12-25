import { safeMerchRedirect } from "./merch/login-redirect.ts"

/** Halaman yang boleh jadi tujuan setelah masuk. Pilihan lapangan dan jam ikut di query (`/venue/x/booking?...`). */
const ALLOWED = ["/", "/booking", "/venue", "/venues", "/my-bookings", "/fitness", "/academy", "/profile", "/notifications", "/mitra", "/news", "/bantuan"]

/**
 * Tujuan setelah masuk. Hanya jalur internal: tanpa `//`, skema URL, garis miring terbalik, atau karakter kontrol.
 * Jalur /merch lewat `safeMerchRedirect`. Selain itu kembali ke beranda.
 */
export function safeNextPath(path?: string | null): string {
  if (!path || typeof path !== "string") return "/"
  if (/[\u0000-\u001f\u007f\\]/.test(path)) return "/"
  if (path.startsWith("//") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return "/"
  if (!path.startsWith("/")) return "/"
  if (/^\/merch(?:\/|\?|$)/.test(path)) return safeMerchRedirect(path)
  let parsed: URL
  try {
    parsed = new URL(path, "https://stadione.local")
  } catch {
    return "/"
  }
  if (parsed.origin !== "https://stadione.local") return "/"
  const name = parsed.pathname
  const ok = ALLOWED.some((a) => (a === "/" ? name === "/" : name === a || name.startsWith(`${a}/`)))
  return ok ? `${name}${parsed.search}` : "/"
}

export function loginUrl(next?: string | null): string {
  const safe = safeNextPath(next)
  return safe === "/" ? "/login" : `/login?redirect=${encodeURIComponent(safe)}`
}
