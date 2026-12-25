"use client"

/** Galat paling dasar (layout akar sendiri gagal). Menu bawah HP dibuat ulang statis supaya tetap ada. */
const TABS = [
  { href: "/", label: "Beranda" },
  { href: "/booking", label: "Booking" },
  { href: "/merch", label: "Merch" },
  { href: "/news", label: "Berita" },
  { href: "/profile", label: "Profil" },
]

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id">
      <body style={{ margin: 0, background: "#101010", color: "#F8F7F4", fontFamily: "system-ui, sans-serif", paddingBottom: "calc(59px + env(safe-area-inset-bottom))" }}>
        <div style={{ minHeight: "calc(100dvh - 59px)", display: "grid", placeItems: "center", textAlign: "center", padding: 32 }}>
          <div>
            <h1 style={{ fontSize: 18 }}>Halaman ini belum bisa dibuka</h1>
            <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 20px", borderRadius: 10, border: 0, background: "#84102D", color: "#fff", fontWeight: 600 }}>Coba lagi</button>
          </div>
        </div>
        <nav aria-label="Navigasi bawah" data-testid="app-bottom-nav" style={{ position: "fixed", left: 0, right: 0, bottom: 0, display: "flex", background: "#fff", borderTop: "1px solid #E3E2E6", paddingBottom: "env(safe-area-inset-bottom)" }}>
          {TABS.map((t) => (
            <a key={t.href} href={t.href} style={{ flex: 1, minHeight: 56, display: "grid", placeItems: "center", color: "#101010", fontSize: 11, textDecoration: "none" }}>{t.label}</a>
          ))}
        </nav>
      </body>
    </html>
  )
}
