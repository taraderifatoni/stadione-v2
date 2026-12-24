import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import type { generatePlaybookSummary } from "./playbook.ts"
import { juaraLabel } from "./labels.ts"

type Summary = ReturnType<typeof generatePlaybookSummary>
type GStateLike = Parameters<jsPDF["setGState"]>[0]
interface PdfDocExtension {
  GState: new (options: { opacity: number }) => GStateLike
  lastAutoTable: { finalY: number }
}

export interface PdfIdentityMeta { downloader: string; role: string; timestamp: string }

/** Bounded, readable footer lines. Identity is never truncated; long values wrap within page width. */
export function identityFooterLines(meta: PdfIdentityMeta, maxChars = 92): string[] {
  const full = `RAHASIA — ${meta.downloader} | ${meta.role} | ${meta.timestamp}`
  const words = full.split(" ")
  const lines: string[] = []
  let line = ""
  for (const word of words) {
    if (!line) line = word
    else if ((line + " " + word).length <= maxChars) line += " " + word
    else { lines.push(line); line = word }
  }
  if (line) lines.push(line)
  return lines
}

export async function buildBoardroomPdf(summary: Summary, meta: PdfIdentityMeta): Promise<Uint8Array> {
  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const ext = doc as unknown as PdfDocExtension
  const watermark = `RAHASIA — ${meta.downloader} | ${meta.role} | ${meta.timestamp}`

  // Decorative diagonal watermark only; readable identity is in the bounded header/footer below.
  const addWatermark = () => {
    const pages = doc.getNumberOfPages()
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i)
      doc.saveGraphicsState()
      doc.setGState(new ext.GState({ opacity: 0.06 }))
      doc.setFontSize(24)
      doc.setTextColor(15, 23, 42)
      doc.text(watermark, 105, 148, { angle: 45, align: "center" })
      doc.restoreGraphicsState()
    }
  }

  // Header: confidentiality label fully inside page bounds.
  doc.setFontSize(9)
  doc.setTextColor(120, 20, 35)
  doc.text("RAHASIA — DOKUMEN INTERNAL KLUB", 14, 10)
  doc.setTextColor(15, 23, 42)

  doc.setFontSize(16)
  doc.text("Master Club Playbook — Stadione JUARA", 14, 26)
  doc.setFontSize(10)
  doc.text(`Horizon: ${summary.horizonYears} tahun | Gaya Bermain: ${juaraLabel(summary.tacticalDna)}`, 14, 34)
  doc.text(`Total slot skuad: ${summary.totalSlots}`, 14, 40)

  autoTable(doc, {
    startY: 48,
    head: [["Kelompok Usia", "Persen", "Slot"]],
    body: summary.ageMatrix.map((b) => [b.bracket, `${b.percent}%`, String(b.slots)]),
  })
  autoTable(doc, {
    startY: ext.lastAutoTable.finalY + 8,
    head: [["Grade", "Kuota", "Beban Gaji"]],
    body: [
      ["A", summary.gradeQuota.A.join("–"), "45–50%"],
      ["B", summary.gradeQuota.B.join("–"), "35–40%"],
      ["C", summary.gradeQuota.C.join("–"), "10–15%"],
    ],
  })
  autoTable(doc, {
    startY: ext.lastAutoTable.finalY + 8,
    head: [["Rasio Biaya Skuad", "Status"]],
    body: [["Status", juaraLabel(summary.scrStatus)]],
  })

  addWatermark()

  // Footer: full identity/role/time as readable text wrapped inside A4 bounds.
  const footer = identityFooterLines(meta)
  doc.setFontSize(8)
  doc.setTextColor(80, 80, 80)
  footer.forEach((line, i) => doc.text(line, 14, 277 + i * 5))
  doc.setTextColor(15, 23, 42)

  const buffer = doc.output("arraybuffer") as ArrayBuffer
  return new Uint8Array(buffer)
}
