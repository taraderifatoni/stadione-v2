import { notFound } from "next/navigation"

export const dynamic = "force-dynamic"
import WorkspaceShell from "@/components/juara/WorkspaceShell"
import BoardroomContent from "@/components/juara/review/BoardroomContent"

/**
 * Review harness ONLY: the REAL WorkspaceShell (navy sidebar, topbar, context tabs,
 * mobile drawer) wrapped around labelled synthetic boardroom content. Gated at runtime;
 * auth is unchanged — the shell shows the actual session state (none in harness).
 */
export default function ShellReviewPage() {
  if (process.env.JUARA_REVIEW_HARNESS !== "1") notFound()
  return (
    <>
      <div className="ju-preview-banner">
        <b>REVIEW HARNESS — DATA SINTETIS</b>
        <span>Memakai workspace shell nyata; tanpa sesi produksi. Bukan menu produksi.</span>
      </div>
      <WorkspaceShell><BoardroomContent /></WorkspaceShell>
    </>
  )
}
