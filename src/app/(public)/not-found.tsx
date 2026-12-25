import Link from "next/link"

/** 404 di dalam kerangka publik: header dan menu bawah HP tetap tampil (notFound() dari halaman seperti /news/[slug]). */
export default function PublicNotFound() {
  return (
    <div style={{ padding: "64px 20px", textAlign: "center", maxWidth: 420, margin: "0 auto" }}>
      <div style={{ fontSize: 64, fontWeight: 900, color: "#84102D", lineHeight: 1 }}>404</div>
      <h1 style={{ fontSize: 20, fontWeight: 800, margin: "16px 0 8px", color: "#101010" }}>Halaman tidak ditemukan</h1>
      <p style={{ fontSize: 15, color: "#5F5E66", margin: "0 0 24px" }}>Halaman yang kamu cari sudah pindah atau belum tersedia.</p>
      <Link href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: 48, padding: "0 28px", borderRadius: 12, background: "#84102D", color: "#fff", fontWeight: 700, textDecoration: "none" }}>
        Kembali ke beranda
      </Link>
    </div>
  )
}
