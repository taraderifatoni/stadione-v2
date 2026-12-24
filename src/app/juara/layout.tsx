import type { ReactNode } from "react"
import type { Metadata } from "next"
import { SessionProvider } from "@/components/juara/SessionProvider"
import "./juara.css"

export const metadata: Metadata = {
  title: "Stadione JUARA",
  description: "Ruang kerja direksi klub: visi, playbook, dan proyeksi keuangan.",
}

export default function JuaraLayout({ children }: { children: ReactNode }) {
  return (
    <div className="ju-root">
      <SessionProvider>{children}</SessionProvider>
    </div>
  )
}
