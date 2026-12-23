"use client"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { Kit3D } from "../../_kit3d"
import { PALETTES } from "@/lib/merch/catalog"
import type { Bottom, Outer } from "@/lib/merch/mannequin3d"

// Halaman contoh (prototipe) untuk menilai manekin 3D. Parameter: ?angle=0&bottom=shorts&p=2&t=3&product=Bola
function Inner() {
  const q = useSearchParams()
  const angle = q.get("angle")
  const spec = {
    product: q.get("product") || "Bola",
    template: Number(q.get("t") ?? 3),
    colors: [...PALETTES[Number(q.get("p") ?? 2) % PALETTES.length]],
    font: 1, collar: q.get("collar") || "V", sleeve: q.get("sleeve") || "Pendek", name: "MERAH PUTIH", number: "10", position: 0,
  }
  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: 16 }}>
      <Kit3D spec={spec} bottom={(q.get("bottom") as Bottom) || "shorts"} outer={(q.get("outer") as Outer) || "none"} still={angle === null ? undefined : Number(angle)} showControls={q.get("ui") !== "0"} />
    </main>
  )
}
export default function Page() { return <Suspense><Inner /></Suspense> }
