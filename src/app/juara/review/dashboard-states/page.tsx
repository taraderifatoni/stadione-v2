import { notFound } from "next/navigation"
import DashboardStatesPreview from "@/components/juara/DashboardStatesPreview"

export const dynamic = "force-dynamic"

/** LOCAL VISUAL FIXTURE ONLY — not authenticated, not tenant evidence. */
export default function DashboardStatesPage() {
  if (process.env.JUARA_REVIEW_HARNESS !== "1") notFound()
  return (
    <>
      <div className="ju-preview-banner">
        <b>PRATINJAU TAMPILAN — DATA CONTOH</b>
        <span>Pratinjau berbagai kondisi ringkasan klub menggunakan data contoh.</span>
      </div>
      <DashboardStatesPreview />
    </>
  )
}
