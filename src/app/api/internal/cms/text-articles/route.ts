import { NextRequest, NextResponse } from "next/server"
import { isWorkerAuthorized } from "@/lib/worker-secret"
import { runTextArticles } from "@/lib/cms/text-articles"

export const runtime = "nodejs"
export const maxDuration = 300

/** Text-only article path. CMS_TEXT_ARTICLES=off (default) | draft | auto. dry_run=true never writes. */
export async function POST(request: NextRequest) {
  if (!isWorkerAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const input = await request.json().catch(() => ({}))
  try {
    const out = await runTextArticles({ dryRun: input.dry_run === true, limit: Number.isInteger(input.limit) ? input.limit : undefined })
    return NextResponse.json({ checked_at: new Date().toISOString(), ...out })
  } catch {
    return NextResponse.json({ error: "Text article run failed" }, { status: 500 })
  }
}
