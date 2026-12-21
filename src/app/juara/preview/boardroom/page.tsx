import { notFound } from "next/navigation"

export const dynamic = "force-dynamic"
import SquadPreview from "@/components/juara/review/SquadPreview"

/**
 * Review harness ONLY. Gated by JUARA_REVIEW_HARNESS=1 at runtime; excluded from
 * normal production flow. Data is synthetic and labelled. No auth is weakened.
 */
export default function SquadPreviewPage() {
  if (process.env.JUARA_REVIEW_HARNESS !== "1") notFound()
  return <SquadPreview />
}
