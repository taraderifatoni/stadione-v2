import type { Metadata } from "next"
import { MerchFrame } from "@/components/shared/MerchFrame"
import "./merch.css"
import "./studio.css"

export const metadata: Metadata = {
  title: "Stadione Merch — Jersey, Apparel & Merchandise Tim",
  description:
    "Studio desain jersey dan merchandise komunitas Stadione: 200 desain jersey siap pakai, warna bebas, harga jelas sebelum bayar.",
}

export default function MerchLayout({ children }: { children: React.ReactNode }) {
  return <MerchFrame>{children}</MerchFrame>
}
