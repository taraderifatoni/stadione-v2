import type { Metadata } from "next"
import Link from "next/link"
import { MitraDaftarLink } from "./_cta"

export const metadata: Metadata = {
  title: "Gabung Jadi Mitra Pembuat Jersey — Stadione Merch",
  description:
    "Punya konveksi atau vendor jersey olahraga? Jadi mitra produksi Stadione Merch: pesanan tim masuk langsung, pembayaran lunas sebelum produksi, tanpa biaya pasang.",
}

const STEPS = [
  {
    num: "01",
    title: "Daftar 1 layar",
    desc: "Isi nama konveksi, kota operasional, email kontak, kapasitas harian, dan estimasi pengerjaan di portal mitra, lalu tambahkan layanan produksi.",
  },
  {
    num: "02",
    title: "Verifikasi tim Stadione",
    desc: "Tim Stadione meninjau profil usaha, pilihan bahan, dan standar kualitas konveksimu. Syarat dan skema bagi hasil dibahas saat verifikasi.",
  },
  {
    num: "03",
    title: "Terima pesanan lunas",
    desc: "Setelah terverifikasi dan slot kapasitas aktif, pesanan tim yang masuk sudah lengkap dengan desain, roster ukuran, dan dibayar lunas penuh sebelum produksi.",
  },
  {
    num: "04",
    title: "Produksi dan kirim",
    desc: "Unggah foto contoh desain untuk persetujuan pembeli, jalankan produksi, lengkapi cek kualitas (QC) 3 poin, lalu kirim dengan nomor resi untuk proses pencairan.",
  },
] as const

const REQUIREMENTS = [
  {
    kicker: "01 · Kapasitas",
    title: "Kapasitas & estimasi waktu",
    items: [
      "Perkiraan kapasitas produksi harian (pcs per hari) yang realistis.",
      "Minimal pesanan (MOQ), harga satuan, dan estimasi hari pengerjaan per layanan.",
      "Kesanggupan memperbarui sisa slot kapasitas di portal mitra.",
    ],
  },
  {
    kicker: "02 · Contoh hasil",
    title: "Contoh hasil & standar QC",
    items: [
      "Pilihan bahan yang tersedia (misalnya dryfit, katun, atau fleece) beserta profil cetak.",
      "Kesiapan mengunggah foto contoh desain sebelum produksi massal dimulai.",
      "Komitmen cek kualitas (QC): jumlah & ukuran roster, nama & nomor punggung, serta logo, warna, dan jahitan.",
    ],
  },
  {
    kicker: "03 · Kontak",
    title: "Kontak aktif penanggung jawab",
    items: [
      "Nama konveksi/vendor dan kota atau kabupaten lokasi produksi.",
      "Email kontak aktif untuk koordinasi verifikasi, pesanan masuk, dan pencairan.",
      "Akun Stadione yang digunakan untuk masuk dan mengelola portal mitra.",
    ],
  },
] as const

const FAQS = [
  {
    q: "Apakah ada biaya pendaftaran atau biaya pasang?",
    a: "Tidak ada biaya pendaftaran maupun biaya pasang di muka. Kamu bisa mendaftarkan konveksi dan menyiapkan layanan di portal mitra secara gratis.",
  },
  {
    q: "Bagaimana skema bagi hasil atau komisi mitra?",
    a: "Syarat dan skema bagi hasil dibahas saat verifikasi bersama tim Stadione, disesuaikan dengan kategori produk, layanan, dan kapasitas konveksimu.",
  },
  {
    q: "Kapan produksi dimulai dan kapan dana dicairkan?",
    a: "Produksi hanya dimulai setelah pesanan dibayar lunas penuh oleh pembeli dan foto contoh desain dari konveksimu disetujui. Setelah produksi selesai, 3 poin cek kualitas (QC) dinyatakan lulus, dan nomor resi pengiriman dimasukkan, pencairan dana diproses.",
  },
  {
    q: "Produk apa saja yang bisa dibuka di portal mitra?",
    a: "Kamu bebas membuka layanan sesuai spesialisasi konveksimu: jersey bola, futsal, padel, lari, basket, sepeda, badminton, esports, hingga kaos komunitas, hoodie, tote bag, dan topi.",
  },
  {
    q: "Apakah konveksi harus menerima pesanan satuan?",
    a: "Tidak harus. Kamu menentukan sendiri minimal pesanan (MOQ), harga satuan, jenis bahan, estimasi hari produksi, dan sisa slot kapasitas untuk tiap layanan.",
  },
  {
    q: "Apa yang terjadi setelah saya klik Daftar jadi mitra?",
    a: "Jika belum masuk akun Stadione, kamu akan diarahkan ke halaman masuk lalu otomatis kembali ke portal pendaftaran mitra. Lengkapi profil konveksi, tambahkan minimal satu layanan, lalu ajukan verifikasi.",
  },
] as const

export default function MerchMitraPage() {
  return (
    <div className="m-wrap">
      <section className="m-hero" aria-labelledby="mitra-hero-title">
        <div className="m-kicker">Mitra produksi · Konveksi &amp; vendor</div>
        <h1 id="mitra-hero-title" className="m-h1" style={{ maxWidth: "16ch" }}>
          Punya konveksi?<br />
          Jadi mitra pembuat{" "}
          <span style={{ color: "var(--m-lime)" }}>jersey Stadione.</span>
        </h1>
        <p className="m-lead">
          Terima pesanan jersey dan apparel tim dari komunitas olahraga di seluruh Indonesia. Desain dan roster ukuran
          sudah rapi, pembayaran lunas sebelum produksi, tanpa biaya pasang.
        </p>

        <div className="m-btn-row m-mitra-hero-cta" style={{ marginTop: 20 }}>
          <MitraDaftarLink className="m-btn m-btn-primary m-btn-lg">Daftar jadi mitra</MitraDaftarLink>
          <a href="#cara-kerja" className="m-btn m-btn-lg">Lihat cara kerjanya</a>
        </div>

        <div className="m-mitra-hero-points">
          <div className="m-mitra-hero-point">
            <strong>Pesanan tim masuk langsung</strong>
            <span>Desain, jumlah, dan daftar nama/nomor pemain terstruktur di portal vendor.</span>
          </div>
          <div className="m-mitra-hero-point">
            <strong>Lunas sebelum produksi</strong>
            <span>Produksi baru jalan setelah pesanan dibayar penuh dan contoh desain disetujui.</span>
          </div>
          <div className="m-mitra-hero-point">
            <strong>Tanpa biaya pasang</strong>
            <span>Atur harga satuan, MOQ, dan kapasitas harian sendiri. Dicairkan setelah kirim.</span>
          </div>
        </div>
      </section>

      <section className="m-section" id="cara-kerja" aria-labelledby="mitra-steps-title">
        <div className="m-section-head">
          <div>
            <div className="m-kicker">Cara kerjanya</div>
            <h2 id="mitra-steps-title" className="m-h2" style={{ marginTop: 6 }}>
              Empat langkah dari daftar sampai kirim
            </h2>
            <p>Alur kerja jelas untuk menjaga ketepatan ukuran, kualitas cetak, dan keamanan pembayaran.</p>
          </div>
          <MitraDaftarLink className="m-btn m-btn-primary">Daftar sekarang</MitraDaftarLink>
        </div>

        <ol className="m-step-grid" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {STEPS.map((step) => (
            <li key={step.num} className="m-step">
              <span className="m-step-num">{step.num}</span>
              <h3 className="m-h3">{step.title}</h3>
              <p className="m-small m-muted" style={{ margin: 0 }}>{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="m-section" id="kebutuhan" aria-labelledby="mitra-req-title">
        <div className="m-section-head">
          <div>
            <div className="m-kicker">Kebutuhan mitra</div>
            <h2 id="mitra-req-title" className="m-h2" style={{ marginTop: 6 }}>
              Yang perlu disiapkan sebelum daftar
            </h2>
            <p>Siapkan tiga hal berikut agar proses pendaftaran dan verifikasi tim Stadione berjalan cepat.</p>
          </div>
        </div>

        <div className="m-req-grid">
          {REQUIREMENTS.map((req) => (
            <article key={req.kicker} className="m-req-card">
              <span className="m-kicker">{req.kicker}</span>
              <h3 className="m-h3" style={{ margin: 0 }}>{req.title}</h3>
              <ul className="m-req-list">
                {req.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="m-terms-note" role="note">
          <span>
            <strong>Transparan sejak awal:</strong> tanpa biaya pasang di muka. Syarat dan skema bagi hasil dibahas saat verifikasi.
          </span>
          <MitraDaftarLink className="m-btn m-btn-ink">Buka formulir mitra</MitraDaftarLink>
        </div>
      </section>

      <section className="m-section" id="faq" aria-labelledby="mitra-faq-title">
        <div className="m-section-head">
          <div>
            <div className="m-kicker">FAQ singkat</div>
            <h2 id="mitra-faq-title" className="m-h2" style={{ marginTop: 6 }}>
              Pertanyaan yang sering ditanyakan
            </h2>
          </div>
        </div>

        <div className="m-faq-list">
          {FAQS.map((item) => (
            <details key={item.q} className="m-faq-item">
              <summary>{item.q}</summary>
              <p className="m-faq-body">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="m-section" aria-labelledby="mitra-cta-title">
        <div className="m-mitra-cta-band">
          <div>
            <div className="m-kicker">Siap mulai?</div>
            <h2 id="mitra-cta-title" className="m-h2">Daftarkan konveksimu hari ini</h2>
            <p className="m-lead">
              Daftar 1 layar di portal mitra, lalu ajukan verifikasi. Syarat dan skema bagi hasil dibahas saat verifikasi.
            </p>
          </div>
          <div className="m-btn-row">
            <MitraDaftarLink className="m-btn m-btn-primary m-btn-lg">Daftar jadi mitra</MitraDaftarLink>
            <Link href="/merch" className="m-btn m-btn-lg">Lihat katalog Merch</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
