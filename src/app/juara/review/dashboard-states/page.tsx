import { notFound } from "next/navigation"
import DashboardStatesPreview from "@/components/juara/DashboardStatesPreview"

export const dynamic = "force-dynamic"

/** LOCAL VISUAL FIXTURE ONLY — not authenticated, not tenant evidence. */
export default function DashboardStatesPage() {
  if (process.env.JUARA_REVIEW_HARNESS !== "1") notFound()
  return (
    <>
      <div className="ju-preview-banner">
        <b>LOCAL VISUAL FIXTURE — BUKAN SESI TERAUTENTIKASI</b>
        <span>State rendering review untuk dashboard; bukan bukti data klub atau RLS.</span>
      </div>
      <DashboardStatesPreview />
    </>
  )
}
