"use client"

import Link from "next/link"

/** Galat di dalam halaman: tetap di dalam layout akar, jadi menu bawah HP tetap tampil. */
export default function GlobalRouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div style={{ minHeight: "calc(100dvh - var(--app-nav-h, 0px))", background: "#101010", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center", padding: 40, maxWidth: 360 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: "#F8F7F4" }}>Halaman ini belum bisa dibuka</div>
        <div style={{ fontSize: 14, color: "#C9C8CE", marginTop: 8, marginBottom: 24 }}>Coba lagi sebentar, atau kembali ke beranda.</div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 20px", borderRadius: 10, border: "1px solid #5F5E66", background: "transparent", color: "#F8F7F4", fontWeight: 600, cursor: "pointer" }}>Coba lagi</button>
          <Link href="/" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 20px", borderRadius: 10, background: "#84102D", color: "#fff", fontWeight: 600, textDecoration: "none" }}>Beranda</Link>
        </div>
      </div>
    </div>
  )
}
