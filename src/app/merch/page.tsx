"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { PRODUCTS, MOTIF_NAMES, PALETTES, estimateUnitIdr, discountPctFor } from "@/lib/merch/catalog"
import {
  COMING_SOON_LOOK_OPTIONS,
  HERO_PREVIEW_CAPTION,
  WAITLIST_NOTICE,
} from "@/lib/merch/look-options"
import { KitPreview, fmtIdr, paletteOf, basePriceOf, SectionHead } from "./_ui"
import { Kit3D } from "./_kit3d"

const QTY_OPTIONS = [1, 12, 24, 50, 100]
const PRODUCT_HINTS: Record<string, string> = {
  Bola: "Jersey sepak bola", Futsal: "Jersey futsal", Padel: "Atasan padel", Lari: "Jersey lari / singlet",
  Basket: "Jersey basket", Sepeda: "Jersey sepeda", Badminton: "Jersey badminton", Esports: "Jersey esports",
  Kaos: "Kaos komunitas", Hoodie: "Hoodie tim", "Tote bag": "Tote bag Merch", Topi: "Topi Merch",
}

const PARTNER_BENEFITS = [
  {
    num: "01",
    title: "Pesanan tim masuk langsung",
    desc: "Desain, kategori, jumlah, dan daftar ukuran pemain sudah rapi di portal vendor saat pesanan masuk.",
  },
  {
    num: "02",
    title: "Pembayaran dijamin & dicairkan setelah kirim",
    desc: "Produksi dimulai setelah pesanan dibayar lunas penuh dan contoh desain disetujui pembeli; pencairan diproses setelah lulus cek kualitas (QC) dan resi pengiriman tercatat.",
  },
  {
    num: "03",
    title: "Tanpa biaya pasang",
    desc: "Daftarkan konveksi, atur layanan, harga satuan, minimal pesanan, dan kapasitas harian tanpa biaya pendaftaran di muka.",
  },
] as const

export default function MerchHomePage() {
  const [palette, setPalette] = useState(0)
  const [qty, setQty] = useState(12)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)
    const p = sp.get("palette")
    if (p && /^\d+$/.test(p)) setPalette(Math.min(PALETTES.length - 1, Number(p)))
    const q = Number(sp.get("qty"))
    if (QTY_OPTIONS.includes(q)) setQty(q)
  }, [])

  const heroSpec = useMemo(() => ({
    product: "Bola", template: 7, colors: paletteOf(palette), font: 0, collar: "V", sleeve: "Pendek",
    name: "STADIONE", number: "10", position: 0,
  }), [palette])

  const randomLink = useMemo(() => {
    const p = PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)]
    return `/merch/studio/new?product=${encodeURIComponent(p)}&template=${Math.floor(Math.random() * 30)}&palette=${Math.floor(Math.random() * PALETTES.length)}`
  }, [])

  return (
    <div className="m-wrap">
      <section className="m-hero" aria-labelledby="merch-hero-title">
        <div className="m-hero-grid">
          <div className="m-hero-copy">
            <div className="m-hero-intro">
              <div className="m-kicker">Stadione Merch · Studio komunitas</div>
              <h1 id="merch-hero-title" className="m-h1">Desain jersey tim.<br />Harga jelas.<br /><span style={{ color: "var(--m-lime)" }}>Produksi terpercaya.</span></h1>
            </div>
            <p className="m-lead">
              12 kategori, 30 motif siap pakai, dan 10 palet warna. Mulai dari satu potong atau kumpulkan roster tim —
              harga lengkap kamu lihat sebelum bayar.
            </p>
            <div className="m-hero-actions">
              <div className="m-btn-row m-hero-cta" style={{ marginTop: 18 }}>
                <Link href={`/merch/studio/new?palette=${palette}`} className="m-btn m-btn-primary m-btn-lg">Mulai desain</Link>
                <Link href="/merch/mitra" className="m-btn m-btn-lg m-btn-hero-mitra">Gabung jadi mitra</Link>
                <Link href="/merch/templates" className="m-btn m-btn-lg">Lihat 30 motif</Link>
              </div>
              <div className="m-row m-palette-row" style={{ marginTop: 18, gap: 8 }}>
                {PALETTES.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Paket warna ${i + 1}`}
                    aria-pressed={palette === i}
                    onClick={() => setPalette(i)}
                    className="m-swatch m-swatch-btn"
                    style={{ height: 28, outline: palette === i ? "2px solid var(--m-lime)" : "none", outlineOffset: 2, cursor: "pointer", padding: 0 }}
                  >
                    {(p as readonly string[]).map((c, j) => <span key={j} style={{ background: c }} />)}
                  </button>
                ))}
              </div>
              <div className="m-row-between" style={{ marginTop: 10, gap: 10 }}>
                <p className="m-small" style={{ margin: 0, color: "#C9C8CE" }}>
                  Palet terpilih: {palette + 1}/10. Warna bisa diganti kapan saja di Studio.
                </p>
                <Link href={randomLink} className="m-small m-touch-link" style={{ color: "#F8F7F4", fontWeight: 700, textDecoration: "underline" }}>
                  Acak desain →
                </Link>
              </div>
            </div>
          </div>
          <div className="m-hero-art">
            <div className="m-kit-stage" style={{ width: "100%" }}>
              <Kit3D spec={heroSpec} bottom="shorts" outer="none" showControls={false} />
              <div className="m-row-between">
                <span className="m-small m-muted">{HERO_PREVIEW_CAPTION}</span>
                <span className="m-pill m-pill-lime">Estimasi {fmtIdr(estimateUnitIdr({ product: "Bola", qty: 12 }))}/pcs</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="m-section" id="mitra-konveksi" aria-labelledby="merch-mitra-title">
        <div className="m-partner-band">
          <div className="m-partner-head">
            <div>
              <div className="m-kicker">Mitra produksi · Konveksi &amp; vendor</div>
              <h2 id="merch-mitra-title" className="m-h2">Punya konveksi? Jadi mitra pembuat jersey Stadione</h2>
              <p className="m-lead">
                Terima pesanan jersey dan apparel tim dari komunitas olahraga di seluruh Indonesia lewat alur produksi yang jelas dari persetujuan contoh hingga resi.
              </p>
            </div>
            <Link href="/merch/mitra" className="m-btn m-btn-primary m-btn-lg">
              Gabung jadi mitra
            </Link>
          </div>

          <div className="m-partner-benefits">
            {PARTNER_BENEFITS.map((item) => (
              <article key={item.num} className="m-partner-item">
                <b>{item.num}</b>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </article>
            ))}
          </div>

          <div className="m-partner-foot">
            <span className="m-small m-muted">
              Pendaftaran langsung 1 layar di portal mitra. Syarat dan skema bagi hasil dibahas saat verifikasi.
            </span>
            <Link href="/merch/mitra" className="m-link m-small m-touch-link">
              Pelajari alur &amp; syarat mitra →
            </Link>
          </div>
        </div>
      </section>

      <section className="m-section">
        <div className="m-card m-row-between" style={{ gap: 16 }}>
          <div>
            <div className="m-kicker">Simulasi estimasi</div>
            <div className="m-h3" style={{ marginTop: 6 }}>Pilih jumlah untuk melihat estimasi per potong</div>
            <p className="m-small m-muted" style={{ margin: "4px 0 0" }}>
              Estimasi mengikuti tangga diskon; harga final mengikuti layanan vendor dan slot yang dipilih saat penawaran.
            </p>
          </div>
          <div className="m-btn-row m-qty-row">
            {QTY_OPTIONS.map(q => (
              <button key={q} type="button" className="m-choice" data-active={qty === q} style={{ alignItems: "center", padding: "8px 10px" }}
                onClick={() => setQty(q)} aria-pressed={qty === q}>
                {q} pcs
                <small>{discountPctFor(q) > 0 ? `-${discountPctFor(q)}%` : "harga dasar"}</small>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="m-section" id="katalog">
        <SectionHead
          kicker="12 kategori"
          title="Pilih kategori merchandise"
          desc={`Estimasi harga untuk ${qty} pcs, palet ${palette + 1}. Klik kategori untuk langsung membuka Studio.`}
          action={<Link href={`/merch/studio/new?palette=${palette}`} className="m-btn m-btn-primary">Buka Studio</Link>}
        />
        <div className="m-grid m-grid-products">
          {PRODUCTS.map((product, i) => (
            <Link
              key={product}
              href={`/merch/studio/new?product=${encodeURIComponent(product)}&palette=${palette}&template=${(i * 3 + 2) % 30}`}
              className="m-product-card"
            >
              <div className="m-product-art">
                <KitPreview spec={{
                  product, template: (i * 3 + 2) % 30, colors: paletteOf(palette), font: i % 4,
                  collar: "Bulat", sleeve: product === "Lari" ? "Pendek" : "Pendek",
                  name: product === "Topi" || product === "Tote bag" ? "" : "TIM", number: "7", position: i % 3,
                }} />
              </div>
              <div className="m-product-body">
                <div className="m-row-between" style={{ gap: 8 }}>
                  <span className="m-product-title">{product}</span>
                  <span className="m-pill">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <span className="m-small m-muted">{PRODUCT_HINTS[product]}</span>
                <div style={{ marginTop: "auto", paddingTop: 8 }}>
                  <div className="m-price">
                    {fmtIdr(estimateUnitIdr({ product, qty }))}{" "}
                    <span className="m-price-unit">/pcs</span>
                  </div>
                  <span className="m-small m-muted">Mulai {fmtIdr(basePriceOf(product))}</span>
                  <span className="m-product-cta">Desain sekarang</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="m-section" id="lengkapi-tampilan">
        <SectionHead
          kicker="Lengkapi tampilan"
          title="Celana & setelan tim"
          desc="Lihat padanan lengkap langsung di manekin 3D Studio. Pemesanan celana dan setelan dibuka bertahap."
          action={<Link href={`/merch/studio/new?palette=${palette}&view=3d&look=set`} className="m-btn">Coba di Manekin 3D</Link>}
        />
        <div className="m-card m-stack">
          <div className="m-look-home-grid">
            {COMING_SOON_LOOK_OPTIONS.map(opt => (
              <Link
                key={opt.id}
                href={`/merch/studio/new?palette=${palette}&view=3d&look=${opt.id}`}
                className="m-choice m-look-home-card"
              >
                <span className="m-look-chip-top">
                  <strong>{opt.label}</strong>
                  <span className="m-pill m-look-badge">{opt.priceLabel}</span>
                </span>
                <small>{opt.detail}</small>
                <span className="m-link m-small" style={{ marginTop: "auto" }}>Lihat di Studio 3D →</span>
              </Link>
            ))}
          </div>
          <div className="m-alert m-alert-info m-look-waitlist" role="note">
            {WAITLIST_NOTICE}
          </div>
        </div>
      </section>

      <section className="m-section">
        <SectionHead kicker="30 motif" title="Motif siap pakai, bukan template kosong" desc="15 pola dasar dan 15 varian transformasi. Ganti motif tanpa mengetik apa pun." />
        <div className="m-motif-row">
          {MOTIF_NAMES.slice(0, 11).map((m, i) => (
            <Link key={m} href={`/merch/studio/new?product=Bola&template=${i}&palette=${palette}`} className="m-choice" style={{ alignItems: "center" }}>
              <div className="m-choice-art" style={{ width: "100%" }}>
                <KitPreview spec={{ product: "Bola", template: i, colors: paletteOf(palette), font: 0 }} />
              </div>
              <span>{m}</span>
            </Link>
          ))}
          <Link href="/merch/templates" className="m-choice" style={{ alignItems: "center", justifyContent: "center" }}>
            <strong>+19 motif</strong>
            <small>Lihat semua</small>
          </Link>
        </div>
      </section>

      <section className="m-section">
        <SectionHead kicker="Alur" title="Dari desain sampai jersey di tanganmu" />
        <div className="m-step-grid">
          {[
            ["Desain", "Pilih kategori, motif, palet, font, dan logo. Simpan revisi agar tim bisa memesan ulang."],
            ["Tim & harga", "Ajak anggota lewat tautan, kunci daftar pemain, ketua menyetujui, lalu kamu terima penawaran harga."],
            ["Bayar praktis", "Tiap orang membayar bagiannya sendiri: ketua, anggota, atau sponsor. Lewat QRIS, e-wallet, atau transfer bank."],
            ["Produksi & kirim", "Kamu setujui contoh dari pembuat, lalu pesanan diproduksi, dicek kualitasnya, dan dikirim dengan nomor resi."],
          ].map(([title, desc], i) => (
            <div key={title} className="m-step">
              <span className="m-step-num">{String(i + 1).padStart(2, "0")}</span>
              <div className="m-h3">{title}</div>
              <p className="m-small m-muted" style={{ margin: 0 }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="m-section">
        <div className="m-grid m-grid-3">
          <Link href="/merch/team/new" className="m-card m-stack" style={{ gap: 8 }}>
            <span className="m-kicker">Tim &amp; komunitas</span>
            <span className="m-h3">Buat pesanan tim</span>
            <span className="m-small m-muted">Roster klub, tautan undangan acak 72 jam, kunci daftar, dan pembagian tagihan adil per anggota.</span>
            <span className="m-link" style={{ marginTop: "auto" }}>Buka tim →</span>
          </Link>
          <Link href="/merch/store" className="m-card m-stack" style={{ gap: 8 }}>
            <span className="m-kicker">Official store</span>
            <span className="m-h3">Toko resmi komunitas</span>
            <span className="m-small m-muted">Toko milik kreator dan komunitas dengan moderasi admin, harga, stok, dan preorder.</span>
            <span className="m-link" style={{ marginTop: "auto" }}>Lihat toko →</span>
          </Link>
          <Link href="/merch/my" className="m-card m-stack" style={{ gap: 8 }}>
            <span className="m-kicker">Akun</span>
            <span className="m-h3">Pesanan, aset &amp; portal</span>
            <span className="m-small m-muted">Pantau desain, pesanan, peran kreator, sponsor, vendor partner, dan konsol admin.</span>
            <span className="m-link" style={{ marginTop: "auto" }}>Buka akun →</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
