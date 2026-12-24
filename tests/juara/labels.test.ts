import test from "node:test"
import assert from "node:assert/strict"
import { juaraLabel } from "../../src/lib/juara/labels.ts"
import { buildBoardroomPdf } from "../../src/lib/juara/pdf.ts"
import { generatePlaybookSummary } from "../../src/lib/juara/playbook.ts"

test("juaraLabel: memetakan seluruh peran klub ke label manusiawi", () => {
  assert.equal(juaraLabel("OWNER"), "Pemilik klub")
  assert.equal(juaraLabel("CEO"), "CEO")
  assert.equal(juaraLabel("SPORTING_DIRECTOR"), "Direktur olahraga")
  assert.equal(juaraLabel("HEAD_COACH"), "Pelatih kepala")
  assert.equal(juaraLabel("FINANCE_CONTROLLER"), "Keuangan")
  assert.equal(juaraLabel("CLUB_SECRETARY"), "Sekretaris klub")
})

test("juaraLabel: memetakan kode peran ringkas proyeksi ke label manusiawi", () => {
  assert.equal(juaraLabel("OWN"), "Pemilik klub")
  assert.equal(juaraLabel("SPO"), "Direktur olahraga")
  assert.equal(juaraLabel("COA"), "Pelatih kepala")
  assert.equal(juaraLabel("FIN"), "Keuangan")
  assert.equal(juaraLabel("SEC"), "Sekretaris klub")
})

test("juaraLabel: memetakan status playbook, undangan, dan impor ke bahasa Indonesia", () => {
  assert.equal(juaraLabel("DRAFT"), "Draf")
  assert.equal(juaraLabel("FINAL"), "Final")
  assert.equal(juaraLabel("LOCKED_ACTIVE"), "Aktif")
  assert.equal(juaraLabel("ARCHIVED"), "Diarsipkan")
  assert.equal(juaraLabel("PENDING"), "Menunggu")
  assert.equal(juaraLabel("ACCEPTED"), "Diterima")
  assert.equal(juaraLabel("REJECTED"), "Ditolak")
  assert.equal(juaraLabel("QUARANTINED"), "Perlu ditinjau")
  assert.equal(juaraLabel("COMPLETE"), "Lengkap")
  assert.equal(juaraLabel("PARTIAL"), "Sebagian")
})

test("juaraLabel: memetakan kompetisi, target, gaya main, kedalaman, dan sumber", () => {
  assert.equal(juaraLabel("LIGA_1"), "Liga 1")
  assert.equal(juaraLabel("LIGA_2"), "Liga 2")
  assert.equal(juaraLabel("LIGA_3"), "Liga 3")
  assert.equal(juaraLabel("ACADEMY_PRO"), "Akademi")
  assert.equal(juaraLabel("CHAMPION"), "Juara")
  assert.equal(juaraLabel("PROMOTION"), "Promosi")
  assert.equal(juaraLabel("TOP_4"), "Empat besar")
  assert.equal(juaraLabel("MID_TABLE_SUSTAINABLE"), "Stabil papan tengah")
  assert.equal(juaraLabel("HIGH_PRESSING"), "Gegenpress")
  assert.equal(juaraLabel("STARTER"), "Pemain inti")
  assert.equal(juaraLabel("BACKUP"), "Pelapis")
  assert.equal(juaraLabel("U21_SHADOW"), "Talenta U-21")
  assert.equal(juaraLabel("TEMPLATE_PRD"), "Template standar")
  assert.equal(juaraLabel("INPUT_MANUAL_KLUB"), "Input manual klub")
})

test("juaraLabel: tahan terhadap spasi, huruf kecil, nilai kosong, dan kode tak dikenal", () => {
  assert.equal(juaraLabel(" owner "), "Pemilik klub")
  assert.equal(juaraLabel("draft"), "Draf")
  assert.equal(juaraLabel(null), "—")
  assert.equal(juaraLabel(undefined), "—")
  assert.equal(juaraLabel("   ", "Tidak diatur"), "Tidak diatur")
  assert.equal(juaraLabel("Stabilitas skuad"), "Stabilitas skuad")
  assert.equal(juaraLabel("STATUS_BARU_KLUB"), "Status baru klub")
})

test("PDF boardroom: memakai judul Stadione JUARA dan tidak mencantumkan JUARA.STADIONE.PRO", async () => {
  const summary = generatePlaybookSummary({
    leagueTier: "LIGA_2",
    horizonYears: 1,
    targetOutcome: "CHAMPION",
    tacticalDna: "HIGH_PRESSING",
    formationMode: "MANUAL",
    baseFormation: "4-3-3",
    philosophy: { star: 25, competitive: 45, academy: 30 },
    guardrails: { equity: 15_000_000_000, scrMax: 65 },
  })
  const bytes = await buildBoardroomPdf(summary, {
    downloader: "Budi Owner",
    role: "OWNER",
    timestamp: "23 Nov 2026 07:00 WIB",
  })
  const text = new TextDecoder("latin1").decode(bytes)
  assert.ok(text.includes("Stadione JUARA"))
  assert.equal(text.includes("JUARA.STADIONE.PRO"), false)
})
