import type { Metadata } from "next"
import { S, ACCENTS } from "@/lib/design"
import { PublicHeader } from "@/components/shared/PublicHeader"
import { TopBar } from "@/components/shared/TopBar"
import { MerchSubnav } from "@/components/shared/MerchSubnav"
import { BottomNav } from "@/components/shared/BottomNav"
import "./merch.css"

export const metadata: Metadata = {
  title: "Stadione Merch — Jersey, Apparel & Merchandise Tim",
  description:
    "Studio desain jersey dan merchandise komunitas Stadione: 12 kategori, 30 motif, harga transparan, produksi terverifikasi vendor.",
}

export default function MerchLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="merch-root flex min-h-screen flex-col" data-merch-shell="v1" style={{ background: S.bg }}>
      <PublicHeader
        merch
        accent={ACCENTS.merch.accent}
        ctaBg={ACCENTS.merch.accent}
        ctaInk={ACCENTS.merch.ink}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title="Stadione Merch"
          className="merch-topbar"
          accent={ACCENTS.merch.accent}
          brand="merch"
        />
        <MerchSubnav />
        <main id="isi" tabIndex={-1} className="flex-1 pb-20 md:pb-0">{children}</main>
        <footer className="m-footer">
          <div className="m-footer-inner">
            <span>© {new Date().getFullYear()} Stadione Merch — identitas hitam / putih / lime #E5FF38.</span>
            <span>Harga akhir dihitung server saat penawaran; kapasitas dan vendor dapat berubah.</span>
          </div>
        </footer>
        <div className="fixed inset-x-0 bottom-0 z-50 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <BottomNav accent={ACCENTS.merch.accent} />
        </div>
      </div>
    </div>
  )
}
