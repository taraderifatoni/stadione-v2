/** Identity-derived export metadata and hardened response headers. No client-supplied identity. */
export interface ExportMeta {
  downloader: string
  role: string
  timestamp: string
}

export function exportMetadata(
  user: { email?: string | null; id: string } | null | undefined,
  role: string,
  now: Date = new Date()
): ExportMeta {
  const email = typeof user?.email === "string" ? user.email.trim() : ""
  return {
    downloader: email || String(user?.id || ""),
    role,
    timestamp: now.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour12: false }),
  }
}

export function exportHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="juara-playbook.pdf"',
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  }
}

/** Guard against reintroducing Owner equity into role-safe summary output. */
export function assertNoEquity(summary: unknown): void {
  const text = JSON.stringify(summary).toLowerCase()
  if (text.includes("equity")) throw new Error("EQUITY_LEAK_IN_SUMMARY")
}
