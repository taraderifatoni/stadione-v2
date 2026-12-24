const DEFAULT_REDIRECT = "/merch"

/**
 * Validates and normalizes an internal Merch redirect path (path + optional query).
 * Only paths under `/merch` are accepted; external URLs, protocol-relative URLs (`//`),
 * URI schemes, backslashes, control characters, and traversal outside `/merch` fall back
 * to `/merch`.
 */
export function safeMerchRedirect(path?: string | null): string {
  const raw =
    path === undefined
      ? typeof window !== "undefined" && window.location
        ? `${window.location.pathname}${window.location.search}`
        : DEFAULT_REDIRECT
      : path

  if (typeof raw !== "string") return DEFAULT_REDIRECT
  if (!raw || /[\u0000-\u001f\u007f\\]/.test(raw)) return DEFAULT_REDIRECT
  if (raw.startsWith("//") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return DEFAULT_REDIRECT
  if (!/^\/merch(?:\/|\?|$)/.test(raw)) return DEFAULT_REDIRECT

  try {
    const parsed = new URL(raw, "https://stadione.local")
    if (parsed.origin !== "https://stadione.local") return DEFAULT_REDIRECT
    if (parsed.pathname !== "/merch" && !parsed.pathname.startsWith("/merch/")) {
      return DEFAULT_REDIRECT
    }
    return `${parsed.pathname}${parsed.search}`
  } catch {
    return DEFAULT_REDIRECT
  }
}

/**
 * Builds the login page href that returns the user to the current or given `/merch` page.
 */
export function loginHref(path?: string | null): string {
  return `/login?redirect=${encodeURIComponent(safeMerchRedirect(path))}`
}
