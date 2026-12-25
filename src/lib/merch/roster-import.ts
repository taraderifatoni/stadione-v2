// Membaca daftar tim yang ditempel atau diunggah (WhatsApp, Excel, CSV) menjadi baris pemain,
// lalu menandai yang bermasalah sebelum pembayaran. Murni fungsi, tanpa DOM, supaya mudah diuji.
// Masukan dianggap tidak tepercaya: panjang, jumlah baris, dan karakter dibatasi di sini.
import { STANDARD_SIZES } from "./catalog.ts"

export const MAX_IMPORT_ROWS = 150
export const MAX_IMPORT_CHARS = 20_000
export const MAX_NAME_LEN = 16

export interface ImportedPlayer { name: string; number: string; size: string }
export interface ImportResult { players: ImportedPlayer[]; skipped: number; truncated: boolean }
export type CellRow = string[]

const SIZE_ALIASES: Record<string, string> = {
  XXS: "XS", XS: "XS", S: "S", M: "M", L: "L", XL: "XL", XXL: "2XL", "2XL": "2XL", XXXL: "3XL", "3XL": "3XL",
  KECIL: "S", SEDANG: "M", BESAR: "L",
}

export function normalizeSize(raw: string): string {
  const k = raw.trim().toUpperCase().replace(/[\s.]/g, "")
  return SIZE_ALIASES[k] ?? ""
}

/** Nama untuk dicetak: huruf besar, hanya karakter yang boleh, spasi rapi. Panjang tidak dipotong supaya tetap bisa ditandai. */
export function cleanName(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9 .'-]/g, "").replace(/\s+/g, " ").trim()
}

const NUMBER_RE = /^(?:no\.?|nomor|#)?\s*(\d{1,3})$/i
const HEADER_WORDS = /^(nama|name|pemain|player|nomor|no|number|ukuran|size|punggung|#)$/i
const FILLER = /^(size|ukuran|ukr|no|nomor|nopung|nmr|nama|name|-|–|—|\/|\|)$/i

function classify(cell: string): "size" | "number" | "name" | "empty" {
  const t = cell.trim().replace(/^[(\[]|[)\]]$/g, "").trim()
  if (!t) return "empty"
  if (normalizeSize(t)) return "size"
  if (NUMBER_RE.test(t)) return "number"
  return "name"
}

/** Satu baris sel (atau kata) menjadi satu pemain. Mengembalikan null untuk baris judul atau kosong. */
export function parseCells(cells: string[]): ImportedPlayer | null {
  const parts = cells.map(c => c.trim()).filter(Boolean)
  if (!parts.length) return null
  // Baris judul kolom.
  if (parts.every(p => HEADER_WORDS.test(p) || /^(ukuran|size)$/i.test(p))) return null
  const nameParts: string[] = []
  let number = ""
  let size = ""
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (FILLER.test(p)) {
      // "size L" atau "no 10": kata penunjuk menempel ke kata sesudahnya.
      continue
    }
    const kind = classify(p)
    if (kind === "size" && !size) size = normalizeSize(p.replace(/^[(\[]|[)\]]$/g, ""))
    else if (kind === "number" && !number) number = NUMBER_RE.exec(p.replace(/^[(\[]|[)\]]$/g, "").trim())![1].replace(/^0+(?=\d)/, "")
    else if (kind === "name") nameParts.push(p)
    else if (kind === "size" || kind === "number") nameParts.push(p)
  }
  const name = cleanName(nameParts.join(" "))
  if (!name && !number && !size) return null
  return { name, number, size }
}

function wordsOf(line: string): string[] {
  return line.replace(/[()[\]]/g, " ").split(/[\s,;|]+/).filter(Boolean)
}

/** Tempelan dari WhatsApp, Notes, atau Excel (kolom tersalin berupa tab). */
export function parsePastedRoster(text: string): ImportResult {
  const lines = text.slice(0, MAX_IMPORT_CHARS).split(/\r?\n/)
  const out: ImportedPlayer[] = []
  let skipped = 0
  let truncated = text.length > MAX_IMPORT_CHARS
  for (const raw of lines) {
    // Buang awalan chat WhatsApp "[12/03, 10.15] Budi:" dan nomor urut "1." / "1)".
    let line = raw.replace(/^\s*\[[^\]]{4,30}\]\s*[^:]{1,30}:\s*/, "").replace(/^\s*\d{1,3}\s*[.)]\s+(?=\S)/, "").trim()
    line = line.replace(/^[-*•]\s+/, "")
    if (!line) continue
    const cells = line.includes("\t") ? line.split("\t") : /[;|]/.test(line) ? line.split(/[;|]/) : wordsOf(line)
    // Koma memisahkan sel hanya bila ada beberapa koma; "Budi, L" tetap terbaca lewat kata.
    const p = parseCells(cells.length === 1 && cells[0].includes(",") ? cells[0].split(",") : cells)
    if (!p) { skipped++; continue }
    if (out.length >= MAX_IMPORT_ROWS) { truncated = true; continue }
    out.push(p)
  }
  return dropTitles({ players: out, skipped, truncated })
}

/** Judul seperti "Daftar tim:" hanya berisi teks. Dibuang bila baris lain jelas punya nomor atau ukuran. */
function dropTitles(r: ImportResult): ImportResult {
  const rich = r.players.filter(p => p.number || p.size).length
  if (rich < 2) return r
  const players = r.players.filter(p => p.number || p.size)
  return { ...r, players, skipped: r.skipped + r.players.length - players.length }
}

const COL_NAME = /^(nama|name|pemain|player|nama pemain|nama punggung)$/i
const COL_NUM = /^(no|nomor|number|no\.|no punggung|nomor punggung|nopung|#)$/i
const COL_SIZE = /^(ukuran|size|uk|ukr)$/i

/** Baris dari berkas Excel atau CSV. Memakai judul kolom bila ada, kalau tidak membaca tiap baris seperti tempelan. */
export function parseTableRows(rows: CellRow[]): ImportResult {
  const trimmed = rows.slice(0, MAX_IMPORT_ROWS + 20).map(r => r.slice(0, 20).map(c => String(c ?? "").slice(0, 80)))
  // Judul tabel atau baris kosong boleh ada di atas; cari baris judul kolom di 10 baris pertama.
  const at = Math.max(0, trimmed.slice(0, 10).findIndex(r => r.some(c => COL_NAME.test(c.trim()) || COL_NUM.test(c.trim()) || COL_SIZE.test(c.trim()))))
  const head = trimmed[at] || []
  const iName = head.findIndex(c => COL_NAME.test(c.trim()))
  const iNum = head.findIndex(c => COL_NUM.test(c.trim()))
  const iSize = head.findIndex(c => COL_SIZE.test(c.trim()))
  const hasHeader = iName >= 0 || iNum >= 0 || iSize >= 0
  const out: ImportedPlayer[] = []
  let skipped = 0
  let truncated = rows.length > MAX_IMPORT_ROWS + 20
  for (const r of hasHeader ? trimmed.slice(at + 1) : trimmed) {
    let p: ImportedPlayer | null
    if (hasHeader) {
      const name = iName >= 0 ? cleanName(r[iName] || "") : ""
      const num = iNum >= 0 ? NUMBER_RE.exec((r[iNum] || "").trim().replace(/^['`]+/, ""))?.[1]?.replace(/^0+(?=\d)/, "") || "" : ""
      const size = iSize >= 0 ? normalizeSize(r[iSize] || "") : ""
      p = name || num || size ? { name, number: num, size } : null
    } else p = parseCells(r)
    if (!p) { if (r.some(c => String(c).trim())) skipped++; continue }
    if (out.length >= MAX_IMPORT_ROWS) { truncated = true; continue }
    out.push(p)
  }
  return dropTitles({ players: out, skipped, truncated })
}

/** Isi berkas CSV atau TSV sederhana, dengan tanda kutip. */
export function parseCsv(text: string): CellRow[] {
  const src = text.slice(0, MAX_IMPORT_CHARS * 4).replace(/^\uFEFF/, "")
  const first = src.split(/\r?\n/, 1)[0] || ""
  const sep = first.includes("\t") ? "\t" : (first.match(/;/g)?.length || 0) > (first.match(/,/g)?.length || 0) ? ";" : ","
  const rows: CellRow[] = []
  let row: string[] = [], cell = "", q = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c
    } else if (c === '"') q = true
    else if (c === sep) { row.push(cell); cell = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(cell); cell = ""
      rows.push(row); row = []
      if (rows.length > MAX_IMPORT_ROWS + 40) break
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

export interface PlayerIssue { field: "name" | "number" | "size"; message: string }

/** Masalah yang harus diperbaiki sebelum bayar, per baris. */
export function checkPlayers(players: ImportedPlayer[]): { issues: PlayerIssue[][]; count: number } {
  const byNumber = new Map<string, number>()
  for (const p of players) if (p.number) byNumber.set(p.number, (byNumber.get(p.number) || 0) + 1)
  let count = 0
  const issues = players.map(p => {
    const list: PlayerIssue[] = []
    if (!p.size) list.push({ field: "size", message: "Pilih ukuran" })
    else if (!(STANDARD_SIZES as readonly string[]).includes(p.size)) list.push({ field: "size", message: "Ukuran tidak dikenal" })
    if (p.number && (byNumber.get(p.number) || 0) > 1) list.push({ field: "number", message: `Nomor ${p.number} dipakai lebih dari satu pemain` })
    if (p.number && !/^[0-9]{1,3}$/.test(p.number)) list.push({ field: "number", message: "Nomor 1 sampai 3 angka" })
    if (p.name.length > MAX_NAME_LEN) list.push({ field: "name", message: `Nama maksimal ${MAX_NAME_LEN} huruf (sekarang ${p.name.length})` })
    count += list.length
    return list
  })
  return { issues, count }
}

/** Contoh berkas CSV untuk diunduh, bisa dibuka di Excel. */
export const SAMPLE_CSV = "Nama,Nomor,Ukuran\nBUDI,10,L\nANDI,7,M\nRIZKI,9,XL\n"
