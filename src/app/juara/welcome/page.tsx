import type { Metadata } from "next"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  Compass,
  LibraryBig,
  LineChart,
  ShieldCheck,
  Users,
} from "lucide-react"
import "./welcome.css"

export const metadata: Metadata = {
  title: "Juara Lab by Stadione — Ruang Kerja Klub",
  description:
    "Bangun tim juara dengan satu ruang kerja klub: visi klub, playbook taktik & skuad, dan disiplin keuangan.",
}

const BENEFITS = [
  {
    num: "01",
    title: "Visi Klub",
    icon: Compass,
    description:
      "Tetapkan arah klub dari awal musim tanpa mulai dari kertas kosong. Susun target kompetisi, jangka waktu rencana, dan identitas permainan secara terstruktur.",
    points: [
      "Panduan langkah demi langkah untuk pengurus",
      "Target prestasi dan horizon musim yang jelas",
      "Satu acuan bersama untuk direksi dan staf pelatih",
    ],
  },
  {
    num: "02",
    title: "Playbook Taktik & Skuad",
    icon: LibraryBig,
    description:
      "Satukan gaya bermain, formasi utama, dan komposisi pemain inti hingga talenta muda dalam dokumen resmi yang mudah dibahas saat rapat tim.",
    points: [
      "Formasi dan karakter permainan terdokumentasi",
      "Pemetaan kedalaman posisi skuad per musim",
      "Siap unduh sebagai dokumen PDF rapat pengurus",
    ],
  },
  {
    num: "03",
    title: "Disiplin Keuangan",
    icon: LineChart,
    description:
      "Jaga kesehatan keuangan klub sejak perencanaan. Pantau batas aman biaya skuad dan proyeksi arus kas bulanan sebelum mengambil keputusan belanja pemain.",
    points: [
      "Batas rasio biaya skuad yang terukur",
      "Proyeksi arus kas bulanan sepanjang musim",
      "Keputusan rekrutmen berbasis angka nyata",
    ],
  },
] as const

const CLUB_ROLES = [
  {
    name: "Pemilik klub",
    desc: "Menetapkan arah besar, menyetujui rencana aktif, dan mengatur seluruh tim.",
  },
  {
    name: "CEO",
    desc: "Mengawal operasional, keuangan klub, serta mengundang jajaran pengurus.",
  },
  {
    name: "Direktur olahraga",
    desc: "Menyusun visi teknis, playbook musim, dan kebutuhan komposisi skuad.",
  },
  {
    name: "Pelatih kepala",
    desc: "Mengelola daftar pemain, taktik lapangan, dan acuan latihan dari playbook.",
  },
  {
    name: "Keuangan",
    desc: "Memantau proyeksi kas, struktur biaya skuad, dan kelayakan anggaran.",
  },
  {
    name: "Sekretaris klub",
    desc: "Menjaga kerapian data skuad dan arsip dokumen resmi klub.",
  },
] as const

function JuaraHorizontalLogo({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 547.46 140"
      fill="#FFFFFF"
      className={className}
      role="img"
      aria-label="Juara Lab by Stadione"
    >
      <g transform="translate(5 23.19368131868132) scale(0.3983516483516483)">
        <path d="M87 63L132 5Q136 0 143 0H364L322 58Q318 63 311 63Z M0 235L34 177Q45 159 73 159H150Q173 159 183 138L206 90Q208 84 215 84H307C292 183 243 235 164 235Z" />
      </g>
      <path
        transform="translate(168.0 88) scale(0.09 -0.09)"
        d="M12 158Q12 166 14 186L22 251Q23 256 26.5 259.5Q30 263 35 263H173Q178 263 181.0 259.5Q184 256 183 251L175 184L174 174Q174 156 183.5 145.0Q193 134 209 134Q227 134 240.5 148.0Q254 162 256 184L318 688Q319 693 322.5 696.5Q326 700 331 700H469Q474 700 477.0 696.5Q480 693 479 688L418 186Q407 99 344.5 45.5Q282 -8 191 -8Q109 -8 60.5 37.0Q12 82 12 158Z"
      />
      <path
        transform="translate(208.86 88) scale(0.09 -0.09)"
        d="M35 169Q35 192 37 204L96 688Q97 693 100.5 696.5Q104 700 109 700H247Q252 700 255.0 696.5Q258 693 257 688L196 188L195 177Q195 157 204.5 145.5Q214 134 230 134Q249 134 261.5 149.0Q274 164 277 188L339 688Q339 693 343.0 696.5Q347 700 352 700H489Q500 700 500 688L440 204Q428 108 365.5 50.0Q303 -8 212 -8Q130 -8 82.5 40.0Q35 88 35 169Z"
      />
      <path
        transform="translate(251.34 88) scale(0.09 -0.09)"
        d="M297 11 295 98Q296 100 294.0 101.5Q292 103 290 103H185Q179 103 179 98L157 11Q154 0 143 0H5Q-7 0 -3 13L220 689Q223 700 234 700H392Q404 700 404 689L460 13V10Q460 0 449 0H308Q297 0 297 11ZM220 231H285Q290 231 290 236L283 464Q283 468 281.0 468.0Q279 468 277 464L217 236Q217 231 220 231Z"
      />
      <path
        transform="translate(296.25 88) scale(0.09 -0.09)"
        d="M267 10 234 275Q233 279 229 279H215Q211 279 209 274L177 12Q176 7 172.5 3.5Q169 0 164 0H26Q21 0 18.0 3.5Q15 7 16 12L99 688Q100 693 103.5 696.5Q107 700 112 700H321Q398 700 442.5 651.0Q487 602 487 520Q487 496 485 483Q478 427 452.5 382.5Q427 338 388 311Q386 310 385.0 308.5Q384 307 385 305L432 14V12Q432 0 421 0H279Q268 0 267 10ZM243 553 226 411Q226 406 230 406H257Q287 406 306.0 430.5Q325 455 325 498Q325 527 312.0 542.5Q299 558 276 558H249Q245 558 243 553Z"
      />
      <path
        transform="translate(338.82 88) scale(0.09 -0.09)"
        d="M297 11 295 98Q296 100 294.0 101.5Q292 103 290 103H185Q179 103 179 98L157 11Q154 0 143 0H5Q-7 0 -3 13L220 689Q223 700 234 700H392Q404 700 404 689L460 13V10Q460 0 449 0H308Q297 0 297 11ZM220 231H285Q290 231 290 236L283 464Q283 468 281.0 468.0Q279 468 277 464L217 236Q217 231 220 231Z"
      />
      <path
        transform="translate(401.73 88) scale(0.09 -0.09)"
        d="M16 12 99 688Q100 693 103.5 696.5Q107 700 112 700H250Q255 700 258.0 696.5Q261 693 260 688L194 147Q192 142 198 142H396Q401 142 404.0 138.5Q407 135 406 130L391 12Q391 7 387.0 3.5Q383 0 378 0H26Q21 0 18.0 3.5Q15 7 16 12Z"
      />
      <path
        transform="translate(440.34000000000003 88) scale(0.09 -0.09)"
        d="M297 11 295 98Q296 100 294.0 101.5Q292 103 290 103H185Q179 103 179 98L157 11Q154 0 143 0H5Q-7 0 -3 13L220 689Q223 700 234 700H392Q404 700 404 689L460 13V10Q460 0 449 0H308Q297 0 297 11ZM220 231H285Q290 231 290 236L283 464Q283 468 281.0 468.0Q279 468 277 464L217 236Q217 231 220 231Z"
      />
      <path
        transform="translate(485.25 88) scale(0.09 -0.09)"
        d="M222 0H26Q21 0 18.0 3.5Q15 7 16 12L99 688Q100 693 103.5 696.5Q107 700 112 700H283Q374 700 425.5 660.0Q477 620 477 540Q477 518 475 506Q463 410 397 365Q392 362 395 359Q451 313 451 231Q451 221 449 199Q439 103 375.5 51.5Q312 0 222 0ZM243 553 228 425Q226 420 232 420H250Q281 420 298.5 442.5Q316 465 316 505Q316 531 303.5 544.5Q291 558 267 558H249Q245 558 243 553ZM292 238Q292 267 280.0 284.0Q268 301 247 301H217Q212 301 212 296L194 148Q192 143 198 143H227Q255 143 273.5 168.0Q292 193 292 238Z"
      />
      <path
        transform="translate(169.0 120) scale(0.03 -0.03)"
        d="M222 0H26Q21 0 18.0 3.5Q15 7 16 12L99 688Q100 693 103.5 696.5Q107 700 112 700H283Q374 700 425.5 660.0Q477 620 477 540Q477 518 475 506Q463 410 397 365Q392 362 395 359Q451 313 451 231Q451 221 449 199Q439 103 375.5 51.5Q312 0 222 0ZM243 553 228 425Q226 420 232 420H250Q281 420 298.5 442.5Q316 465 316 505Q316 531 303.5 544.5Q291 558 267 558H249Q245 558 243 553ZM292 238Q292 267 280.0 284.0Q268 301 247 301H217Q212 301 212 296L194 148Q192 143 198 143H227Q255 143 273.5 168.0Q292 193 292 238Z"
      />
      <path
        transform="translate(183.07 120) scale(0.03 -0.03)"
        d="M139 14 170 260 169 266 85 686V690Q85 700 96 700H241Q250 700 252 689L274 469Q274 465 276.5 465.0Q279 465 280 469L355 689Q360 700 369 700H515Q521 700 523.0 696.0Q525 692 522 686L332 266L331 260L300 14Q300 9 296.0 5.5Q292 2 287 2H150Q139 2 139 14Z"
      />
      <path
        transform="translate(203.56 120) scale(0.03 -0.03)"
        d="M26 151Q26 160 28 178L31 209Q32 214 36.0 217.5Q40 221 45 221H180Q191 221 191 209L188 186L187 176Q187 157 196.5 145.5Q206 134 221 134Q240 134 253.5 149.5Q267 165 267 190Q267 209 251.5 227.0Q236 245 192 281Q150 315 125.0 340.0Q100 365 81.5 401.5Q63 438 63 485Q63 550 92.0 601.0Q121 652 172.0 680.0Q223 708 287 708Q368 708 416.0 662.5Q464 617 464 541Q464 532 462 512L459 488Q458 483 454.0 479.5Q450 476 445 476H311Q300 476 300 488L304 516Q306 538 296.5 552.0Q287 566 269 566Q250 566 236.5 549.0Q223 532 223 506Q223 485 238.5 465.5Q254 446 295 412Q346 369 371.5 342.5Q397 316 412.5 285.5Q428 255 428 216Q428 208 426 188Q415 98 353.5 45.0Q292 -8 203 -8Q121 -8 73.5 35.5Q26 79 26 151Z"
      />
      <path
        transform="translate(216.97 120) scale(0.03 -0.03)"
        d="M515 688 501 570Q500 565 496.5 561.5Q493 558 488 558H367Q362 558 362 553L295 12Q295 7 291.0 3.5Q287 0 282 0H145Q134 0 134 12L201 553Q201 558 197 558H81Q76 558 73.0 561.5Q70 565 71 570L85 688Q86 693 90.0 696.5Q94 700 99 700H505Q510 700 513.0 696.5Q516 693 515 688Z"
      />
      <path
        transform="translate(231.25 120) scale(0.03 -0.03)"
        d="M297 11 295 98Q296 100 294.0 101.5Q292 103 290 103H185Q179 103 179 98L157 11Q154 0 143 0H5Q-7 0 -3 13L220 689Q223 700 234 700H392Q404 700 404 689L460 13V10Q460 0 449 0H308Q297 0 297 11ZM220 231H285Q290 231 290 236L283 464Q283 468 281.0 468.0Q279 468 277 464L217 236Q217 231 220 231Z"
      />
      <path
        transform="translate(246.22 120) scale(0.03 -0.03)"
        d="M16 12 99 688Q100 693 103.5 696.5Q107 700 112 700H297Q383 700 432.0 655.0Q481 610 481 532Q481 523 479 503L441 197Q430 108 367.5 54.0Q305 0 211 0H26Q21 0 18.0 3.5Q15 7 16 12ZM198 142 225 143Q246 144 262.0 161.5Q278 179 282 208L316 492Q317 497 317 506Q317 530 305.5 544.0Q294 558 275 558H249Q245 558 243 553L194 147Q192 142 198 142Z"
      />
      <path
        transform="translate(260.35 120) scale(0.03 -0.03)"
        d="M16 12 99 688Q100 693 103.5 696.5Q107 700 112 700H250Q255 700 258.0 696.5Q261 693 260 688L177 12Q176 7 172.5 3.5Q169 0 164 0H26Q21 0 18.0 3.5Q15 7 16 12Z"
      />
      <path
        transform="translate(267.37 120) scale(0.03 -0.03)"
        d="M29 166Q29 177 31 199L68 501Q80 596 142.5 652.0Q205 708 299 708Q384 708 433.5 661.0Q483 614 483 533Q483 523 481 501L443 199Q432 104 368.5 48.0Q305 -8 211 -8Q126 -8 77.5 38.5Q29 85 29 166ZM282 192 320 508Q321 513 321 521Q321 542 311.0 554.0Q301 566 282 566Q261 566 247.0 550.0Q233 534 230 508L191 192L190 181Q190 159 200.0 146.5Q210 134 229 134Q250 134 264.0 149.5Q278 165 282 192Z"
      />
      <path
        transform="translate(281.47 120) scale(0.03 -0.03)"
        d="M391 700H527Q532 700 535.0 696.5Q538 693 537 688L454 12Q454 7 450.0 3.5Q446 0 441 0H287Q277 0 275 10L221 358Q221 361 218.5 361.5Q216 362 216 358L175 12Q174 7 170.5 3.5Q167 0 162 0H26Q21 0 18.0 3.5Q15 7 16 12L99 688Q100 693 103.5 696.5Q107 700 112 700H264Q275 700 277 690L331 340Q331 337 333.5 337.0Q336 337 337 341L378 688Q379 693 382.5 696.5Q386 700 391 700Z"
      />
      <path
        transform="translate(296.83000000000004 120) scale(0.03 -0.03)"
        d="M444 558H249Q245 558 243 553L228 427Q228 422 232 422H339Q344 422 347.0 418.5Q350 415 349 410L334 291Q334 286 330.0 282.5Q326 279 321 279H215Q211 279 209 274L194 147Q192 142 198 142H393Q398 142 401.0 138.5Q404 135 403 130L389 12Q388 7 384.0 3.5Q380 0 375 0H26Q21 0 18.0 3.5Q15 7 16 12L99 688Q100 693 103.5 696.5Q107 700 112 700H461Q472 700 472 688L457 570Q456 565 452.5 561.5Q449 558 444 558Z"
      />
    </svg>
  )
}

export default function JuaraWelcomePage() {
  return (
    <div className="jw-page">
      <header className="jw-header">
        <div className="jw-wrap jw-header-inner">
          <Link href="/" className="jw-header-brand" aria-label="Kembali ke beranda Stadione">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/stadione-horizontal-white.svg"
              alt="Stadione"
              className="jw-header-logo"
              width={132}
              height={30}
            />
            <span className="jw-header-divider" aria-hidden="true" />
            <span className="jw-header-tag">Juara Lab</span>
          </Link>

          <nav className="jw-header-nav" aria-label="Akses Juara Lab">
            <Link href="/" className="jw-nav-link">
              Beranda
            </Link>
            <Link href="/juara/login" className="jw-btn jw-btn-sm jw-btn-ghost-dark">
              Masuk
            </Link>
            <Link href="/juara/signup" className="jw-btn jw-btn-sm jw-btn-paper">
              Daftarkan klub
            </Link>
          </nav>
        </div>
      </header>

      <main id="isi">
        <section className="jw-hero-section" aria-labelledby="jw-hero-title">
          <div className="jw-wrap">
            <div className="jw-hero">
              <div className="jw-hero-content">
                <JuaraHorizontalLogo className="jw-hero-brand" />
                <p className="jw-kicker">Stadione untuk Klub</p>
                <h1 id="jw-hero-title">
                  Bangun tim<br />juara<span className="jw-dot" aria-hidden="true">.</span>
                </h1>
                <p className="jw-hero-lead">
                  Satu ruang kerja bagi pemilik klub, manajemen, dan pelatih untuk menyatukan visi
                  klub, playbook taktik dan skuad, serta disiplin keuangan sepanjang musim.
                </p>

                <div className="jw-hero-actions">
                  <Link href="/juara/signup" className="jw-btn jw-btn-paper">
                    Daftarkan klub <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                  <Link href="/juara/login" className="jw-btn jw-btn-ghost-dark">
                    Masuk
                  </Link>
                </div>

                <ul className="jw-hero-meta" aria-label="Ringkasan keunggulan">
                  <li>
                    <ShieldCheck size={16} aria-hidden="true" />
                    <span>Ruang kerja privat khusus tim klub Anda</span>
                  </li>
                  <li>
                    <Users size={16} aria-hidden="true" />
                    <span>Enam peran pengurus dalam satu sistem rapi</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="jw-section" aria-labelledby="jw-benefits-title">
          <div className="jw-wrap">
            <div className="jw-section-head">
              <p className="jw-kicker jw-kicker-light">Tiga pilar utama</p>
              <h2 id="jw-benefits-title" className="jw-h2">
                Dari arah klub sampai keputusan lapangan<span className="jw-dot" aria-hidden="true">.</span>
              </h2>
              <p className="jw-section-sub">
                Dirancang agar rencana besar klub tidak berhenti di obrolan, melainkan berubah
                menjadi panduan kerja nyata untuk seluruh pengurus.
              </p>
            </div>

            <div className="jw-benefits">
              {BENEFITS.map(({ num, title, icon: Icon, description, points }) => (
                <article key={num} className="jw-benefit-card">
                  <div className="jw-benefit-top">
                    <span className="jw-benefit-icon" aria-hidden="true">
                      <Icon size={21} />
                    </span>
                    <span className="jw-benefit-num" aria-hidden="true">
                      {num}
                    </span>
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <ul className="jw-benefit-points">
                    {points.map((point) => (
                      <li key={point}>
                        <Check size={15} aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="jw-section" aria-labelledby="jw-roles-title">
          <div className="jw-wrap">
            <div className="jw-roles-panel">
              <div>
                <p className="jw-kicker">Kolaborasi terarah</p>
                <h2 id="jw-roles-title" className="jw-h2">
                  Satu ruang kerja untuk seluruh jajaran klub<span className="jw-dot" aria-hidden="true">.</span>
                </h2>
                <p className="jw-section-sub">
                  Undang pengurus sesuai tanggung jawab masing-masing. Informasi sensitif seperti
                  struktur biaya dan keuangan hanya terbuka bagi peran yang berwenang.
                </p>
              </div>

              <div className="jw-roles-grid">
                {CLUB_ROLES.map((role) => (
                  <div key={role.name} className="jw-role-item">
                    <strong>{role.name}</strong>
                    <span>{role.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="jw-section" aria-labelledby="jw-steps-title">
          <div className="jw-wrap">
            <div className="jw-section-head">
              <p className="jw-kicker jw-kicker-light">Cara mulai</p>
              <h2 id="jw-steps-title" className="jw-h2">
                Aktif dalam hitungan menit<span className="jw-dot" aria-hidden="true">.</span>
              </h2>
            </div>

            <ol className="jw-steps">
              <li>
                <b>01</b>
                <h3>Daftarkan klub</h3>
                <p>
                  Masukkan nama klub dan kasta kompetisi Anda. Akun langsung aktif sebagai Pemilik
                  klub tanpa perlu menunggu persetujuan manual.
                </p>
              </li>
              <li>
                <b>02</b>
                <h3>Susun visi &amp; playbook</h3>
                <p>
                  Lengkapi panduan pilihan target, gaya main, dan batas anggaran untuk menghasilkan
                  dokumen rencana musim yang siap dibagikan.
                </p>
              </li>
              <li>
                <b>03</b>
                <h3>Undang pengurus tim</h3>
                <p>
                  Tambahkan pelatih kepala, direktur olahraga, dan bagian keuangan agar seluruh
                  keputusan klub berjalan seirama.
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section className="jw-wrap" aria-labelledby="jw-closing-title">
          <div className="jw-closing">
            <div className="jw-closing-copy">
              <p className="jw-kicker jw-kicker-light">Mulai hari ini</p>
              <h2 id="jw-closing-title" className="jw-h2">
                Siap menata musim klub Anda<span className="jw-dot" aria-hidden="true">?</span>
              </h2>
              <p className="jw-section-sub">
                Buat ruang kerja klub sekarang atau masuk jika tim Anda sudah terdaftar di Stadione.
              </p>
            </div>
            <div className="jw-closing-actions">
              <Link href="/juara/signup" className="jw-btn jw-btn-maroon">
                Daftarkan klub <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/juara/login" className="jw-btn jw-btn-outline-light">
                Masuk
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="jw-footer">
        <div className="jw-wrap jw-footer-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/stadione-horizontal-white.svg"
            alt="Stadione"
            className="jw-footer-logo"
            width={124}
            height={28}
          />
          <nav className="jw-footer-links" aria-label="Tautan Stadione">
            <Link href="/">Beranda Stadione</Link>
            <Link href="/venues">Booking Lapangan</Link>
            <Link href="/merch">Studio Merch</Link>
            <Link href="/juara/signup">Daftarkan klub</Link>
            <Link href="/juara/login">Masuk</Link>
          </nav>
          <small className="jw-footer-note">
            © 2026 Stadione · Juara Lab — Ruang kerja perencanaan dan kolaborasi klub olahraga.
          </small>
        </div>
      </footer>

      <div className="jw-mobile-dock" role="region" aria-label="Aksi cepat Juara Lab">
        <Link href="/juara/login" className="jw-btn jw-btn-outline-light">
          Masuk
        </Link>
        <Link href="/juara/signup" className="jw-btn jw-btn-maroon">
          Daftarkan klub
        </Link>
      </div>
    </div>
  )
}
