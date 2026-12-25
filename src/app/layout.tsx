import type { Metadata, Viewport } from "next"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import { Providers } from "./providers"
import { GlobalBottomNav } from "@/components/shared/GlobalBottomNav"
import "./globals.css"

export const metadata: Metadata = {
  metadataBase: new URL("https://stadione.pro"),
  title: "Stadione • Saatnya Ikut Main",
  description: "Cari lapangan, pilih jam, ajak teman satu tim.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "Stadione • Saatnya Ikut Main",
    description: "Cari lapangan, pilih jam, ajak teman satu tim.",
    url: "https://stadione.pro",
    siteName: "Stadione",
    locale: "id_ID",
    type: "website",
    images: [{ url: "/og/stadione-og.png", width: 1200, height: 630, alt: "Stadione • Saatnya ikut main" }],
  },
  twitter: { card: "summary_large_image", images: ["/og/stadione-og.png"] },
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "Stadione", statusBarStyle: "black-translucent" },
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#101010" }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="h-full antialiased">
      <head>
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-full flex flex-col" style={{ fontFamily: "var(--font-brand)" }}>
        <a className="skip-link" href="#isi">Langsung ke isi</a>
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js')};` }} />
        <TooltipProvider>
          <Providers>{children}</Providers>
          <GlobalBottomNav />
          <Toaster richColors closeButton />
        </TooltipProvider>
      </body>
    </html>
  )
}
