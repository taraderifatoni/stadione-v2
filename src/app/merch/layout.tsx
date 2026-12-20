import type { Metadata } from "next"
import Link from "next/link"
import "./merch.css"

export const metadata: Metadata = {
  title: "Stadione Merch — Jersey, Apparel & Merchandise Tim",
  description:
    "Studio desain jersey dan merchandise komunitas Stadione: 12 kategori, 30 motif, harga transparan, produksi terverifikasi vendor.",
}

export default function MerchLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="merch-root" data-merch-shell="v1">
      <header className="m-topbar">
        <div className="m-topbar-inner">
          <Link href="/merch" className="m-brand" aria-label="Stadione Merch beranda">
            <span className="m-brand-mark" aria-hidden="true">S</span>
            <span className="m-brand-text">STADIONE<em>MERCH</em></span>
          </Link>
          <nav className="m-nav" aria-label="Navigasi Merch">
            <Link href="/merch">Katalog</Link>
            <Link href="/merch/templates">Motif</Link>
            <Link href="/merch/studio/new">Studio</Link>
            <Link href="/merch/my">Tim &amp; Pesanan</Link>
            <Link href="/merch/store">Toko Resmi</Link>
            <Link href="/merch/my" className="m-nav-cta">Akun</Link>
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="m-footer">
        <div className="m-footer-inner">
          <span>© {new Date().getFullYear()} Stadione Merch — identitas hitam / putih / lime #CCFA37.</span>
          <span>Harga akhir dihitung server saat penawaran; kapasitas dan vendor dapat berubah.</span>
        </div>
      </footer>
    </div>
  )
}
