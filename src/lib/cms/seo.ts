import "server-only"

export const SITE_URL = "https://stadione.pro"

export function articleUrl(slug: string) {
  return `${SITE_URL}/news/${slug}`
}

export function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

/** JSON-LD safe for inline <script>: neutralise "<" so content cannot close the tag. */
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}
