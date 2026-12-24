import Link from "next/link"
import { Dumbbell, GraduationCap, Handshake } from "lucide-react"
import "./home.css"
import { NextBookingCard } from "@/components/public/NextBookingCard"

export const dynamic = "force-dynamic"

const MAIN = [
  { href: "/booking", title: "Booking lapangan", sub: "Pilih lapangan, pilih jam, bayar.", img: "/photos/p0.jpg" },
  { href: "/merch", title: "Buat jersey tim", sub: "Desain sendiri, dikirim ke rumah.", img: "/photos/p3.jpg" },
  { href: "/news", title: "Baca berita", sub: "Cerita dan data olahraga yang dalam.", img: "/photos/p2.jpg" },
]

const MORE = [
  { href: "/academy", label: "Akademi anak", Icon: GraduationCap },
  { href: "/fitness", label: "Fitness", Icon: Dumbbell },
  { href: "/mitra", label: "Jadi mitra", Icon: Handshake },
]

export default function HomePage() {
  return (
    <div className="bk-home hm">
      <div className="bk-wrap">
        <h1 className="hm-h1">Mau apa hari ini?</h1>

        <div className="hm-main">
          {MAIN.map((c) => (
            <Link key={c.href} href={c.href} className="hm-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.img} alt="" width={768} height={427} />
              <span className="hm-card-tx">
                <strong>{c.title}</strong>
                <span>{c.sub}</span>
              </span>
            </Link>
          ))}
        </div>

        <NextBookingCard />

        <h2 className="hm-more-h">Lainnya</h2>
        <div className="hm-more">
          {MORE.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="hm-more-item">
              <Icon size={22} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>

        <section className="bk-section" aria-labelledby="bk-mitra-title">
          <h2 id="bk-mitra-title" className="bk-h2">Gabung jadi mitra</h2>
          <div className="bk-cta">
            <article className="bk-cta-card">
              <h3 className="bk-h3">Punya lapangan atau gym?</h3>
              <p>Belum punya sistem booking? Daftarkan venue kamu gratis dan terima booking online lewat Stadione.</p>
              <Link className="bk-btn bk-btn-primary" href="/mitra/venue">Daftarkan venue</Link>
            </article>
            <article className="bk-cta-card">
              <h3 className="bk-h3">Pembuat jersey?</h3>
              <p>Jadi mitra produksi StadioneMerch: terima pesanan jersey tim dari komunitas olahraga di seluruh Indonesia.</p>
              <Link className="bk-btn bk-btn-primary" href="/merch/mitra">Daftar mitra jersey</Link>
            </article>
          </div>
        </section>
      </div>
    </div>
  )
}
