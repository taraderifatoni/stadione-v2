import Link from "next/link"
import { connection } from "next/server"
import { PACKAGES } from "@/lib/merch/price-list"
import { loadPriceTable } from "@/lib/merch/price-table"
import { BRANCHES, COLLECTION, designByCode, type CollectionDesign } from "@/lib/merch/art/catalog"
import { artOrdersOpen } from "@/lib/merch/art-orders"
import { DesignThumb } from "./_koleksi"
import { fmtIdr } from "@/lib/merch/money"

/** Pilihan muka tiap cabang di beranda; koleksi lengkap ada di /merch/templates. */
const PICKS: Record<string, readonly string[]> = {
  sb: ["SB-06", "SB-20", "SB-10", "SB-29", "SB-01", "SB-12"],
  pd: ["PD-05", "PD-20", "PD-10", "PD-35", "PD-46", "PD-12"],
  lr: ["LR-10", "LR-20", "LR-07", "LR-30", "LR-17", "LR-46"],
  es: ["ES-20", "ES-02", "ES-43", "ES-15", "ES-07", "ES-30"],
}
const HERO = ["ES-20", "SB-20", "PD-20"]
const pick = (codes: readonly string[]) => codes.map(designByCode).filter((d): d is CollectionDesign => !!d)

const STEPS = [
  ["Rancang jersey", "Pilih desain, ganti warna, pasang nama tim, logo, dan sponsor."],
  ["Tekan Pesan", "Tempel daftar tim dari WhatsApp, upload Excel, atau isi satu per satu. Kami cek nomor ganda dan ukuran kosong."],
  ["Terima di rumah", "Setujui contohnya dulu, baru jersey diproduksi dan dikirim."],
] as const

export default async function MerchHomePage() {
  const prices = await loadPriceTable()
  // Dibaca tiap kunjungan supaya mengikuti pengaturan server tanpa membangun ulang.
  await connection()
  const open = artOrdersOpen()
  return (
    <div className="m-wrap kl-home">
      <section className="kl-hero" aria-labelledby="merch-hero-title">
        <div>
          <h1 id="merch-hero-title" className="m-h1">Jersey timmu, gayamu sendiri</h1>
          <p>{COLLECTION.length} desain siap pakai. Ubah warnanya, pasang nama dan logo, {open ? "pesan mulai satu jersey." : "lalu simpan. Pemesanan segera dibuka dan kamu bisa minta dikabari."}</p>
          <div className="kl-hero-cta">
            <Link href="/merch/studio/new" className="m-btn m-btn-primary m-btn-lg">Buat jersey</Link>
            <Link href="/merch/templates" className="m-btn m-btn-lg">Lihat koleksi</Link>
          </div>
        </div>
        <div className="kl-hero-art" aria-hidden="true">
          {pick(HERO).map(d => <DesignThumb key={d.code} design={d} eager />)}
        </div>
      </section>

      {BRANCHES.map(b => (
        <section key={b.id} className="kl-row" aria-labelledby={`koleksi-${b.id}`}>
          <div className="kl-row-head">
            <h2 id={`koleksi-${b.id}`} className="m-h3">{b.label}</h2>
            <Link href={`/merch/templates?cabang=${b.id}`} className="m-link m-touch-link">Lihat semua</Link>
          </div>
          <div className="kl-scroll">
            {pick(PICKS[b.id]).map(d => (
              <Link key={d.code} href={`/merch/studio/new?design=${d.code}`} className="kl-card">
                <DesignThumb design={d} />
                <strong>{d.name}</strong>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="kl-price" aria-labelledby="harga-title">
        <h2 id="harga-title" className="m-h2">Pilih paket bahan, harga sudah jelas</h2>
        <dl>
          {PACKAGES.map(p => (
            <div key={p.id}>
              <dt>{p.label}<small style={{ display: "block", fontWeight: 400 }}>{p.fabrics}</small></dt>
              <dd>{fmtIdr(prices["base.atasan." + p.id])}<small>per jersey</small></dd>
            </div>
          ))}
        </dl>
        <p className="st-hint">Harga atasan, cetak sublimasi full print. Mulai 12 pcs harga normal; di bawahnya ada biaya kecil per jersey. Belum termasuk ongkir. Jaket, hoodie, celana, dan tambahan dihitung otomatis di studio.{open ? " Harga pasti muncul sebelum kamu membayar." : ""}</p>
      </section>

      <section aria-labelledby="cara-title">
        <h2 id="cara-title" className="m-h2">Caranya</h2>
        <ol className="kl-how">
          {STEPS.map(([title, desc]) => <li key={title}><strong>{title}</strong><span>{desc}</span></li>)}
        </ol>
      </section>

      <section className="m-mitra-cta-band" aria-labelledby="mitra-title">
        <div>
          <h2 id="mitra-title" className="m-h2">Kamu pembuat jersey?</h2>
          <p className="m-lead">Terima pesanan tim dari seluruh Indonesia. Daftarnya gratis.</p>
        </div>
        <Link href="/merch/mitra" className="m-btn m-btn-primary m-btn-lg">Gabung jadi mitra</Link>
      </section>
    </div>
  )
}
