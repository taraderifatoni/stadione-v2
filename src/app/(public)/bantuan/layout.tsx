import type { Metadata } from "next"

export const metadata: Metadata = { title: "Pusat Bantuan | Stadione" }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
