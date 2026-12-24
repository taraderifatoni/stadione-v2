import type { Metadata } from "next"
import Link from "next/link"
import "../home.css"

export const metadata: Metadata = {
  title: "Jadi mitra Stadione",
  description: "Punya lapangan atau konveksi jersey? Gabung jadi mitra Stadione dan terima pesanan dari komunitas olahraga.",
}

export default function MitraPage() {
  return (
    <div className="bk-home">
      <div className="bk-wrap" style={{ paddingBlock: "40px 56px" }}>
        <h1 className="bk-h2" style={{ marginBottom: 12 }}>Jadi mitra</h1>
        <p style={{ margin: "0 0 28px", color: "var(--muted-ink)", maxWidth: "52ch" }}>
          Pilih cara kamu mau bergabung. Pendaftaran gratis dan tidak butuh sistem khusus.
        </p>
        <div className="bk-cta">
          <article className="bk-cta-card">
            <h2 className="bk-h3">Punya lapangan atau gym?</h2>
            <p>Terima booking online dan atur jadwal dari satu tempat. Daftarkan venue kamu gratis.</p>
            <Link className="bk-btn bk-btn-primary" href="/mitra/venue">Daftarkan venue</Link>
          </article>
          <article className="bk-cta-card">
            <h2 className="bk-h3">Pembuat jersey?</h2>
            <p>Terima pesanan jersey tim dari komunitas olahraga di seluruh Indonesia lewat StadioneMerch.</p>
            <Link className="bk-btn bk-btn-primary" href="/merch/mitra">Gabung jadi mitra jersey</Link>
          </article>
        </div>
      </div>
    </div>
  )
}
