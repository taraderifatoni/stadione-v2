/** Strict CSV reader for synthetic W05 fixtures. No third-party parser dependency. */

export interface CsvRow { source_row: number; values: Record<string, string> }
export interface CsvError { source_row: number; code: string; message: string }
export interface CsvPreview {
  header: string[]
  rows: CsvRow[]
  errors: CsvError[]
}

interface RecordSlice { line: number; raw: string }

/** Split on unquoted newlines; a quoted newline stays inside the record. */
function splitRecords(text: string): RecordSlice[] {
  const out: RecordSlice[] = []
  let current = ""
  let quoted = false
  let atFieldStart = true
  let line = 1
  let start = 1
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { current += '""'; i++; continue }
      if (!quoted && atFieldStart) { quoted = true; current += ch; atFieldStart = false; continue }
      if (quoted) { quoted = false; current += ch; continue }
      // Stray quote in an unquoted field is preserved; the field-state parser reports STRAY_QUOTE.
      current += ch; atFieldStart = false; continue
    }
    if (!quoted && ch === ",") { current += ch; atFieldStart = true; continue }
    if (!quoted && (ch === "\n" || ch === "\r")) {
      out.push({ line: start, raw: current })
      if (ch === "\r" && text[i + 1] === "\n") i++
      line++
      start = line
      current = ""
      atFieldStart = true
      continue
    }
    current += ch
    atFieldStart = false
  }
  if (quoted) throw Object.assign(new Error("UNTERMINATED_QUOTE"), { sourceRow: start })
  if (current.length > 0) out.push({ line: start, raw: current })
  return out
}

type FieldState = "START" | "UNQUOTED" | "QUOTED" | "AFTER_QUOTE"

/** Real field-state parser: no silent quote rewriting, no characters after a closing quote. */
function parseRecord(raw: string): string[] {
  const fields: string[] = []
  let field = ""
  let state: FieldState = "START"
  const fail = (code: string, message: string): never => {
    throw Object.assign(new Error(code), { code, message })
  }
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (state === "START") {
      if (ch === '"') { state = "QUOTED"; continue }
      if (ch === ",") { fields.push(""); continue }
      field += ch; state = "UNQUOTED"; continue
    }
    if (state === "UNQUOTED") {
      if (ch === '"') fail("STRAY_QUOTE", "Tanda kutip di luar kolom berkutip tidak diizinkan.")
      if (ch === ",") { fields.push(field); field = ""; state = "START"; continue }
      field += ch; continue
    }
    if (state === "QUOTED") {
      if (ch === '"') { state = "AFTER_QUOTE"; continue }
      field += ch; continue
    }
    // AFTER_QUOTE
    if (ch === '"') { field += '"'; state = "QUOTED"; continue }
    if (ch === ",") { fields.push(field); field = ""; state = "START"; continue }
    fail("CHARS_AFTER_QUOTE", "Karakter setelah tanda kutip penutup tidak diizinkan.")
  }
  if (state === "QUOTED") fail("UNTERMINATED_QUOTE", "Kutipan CSV tidak ditutup.")
  fields.push(field)
  return fields
}

/** Parse a synthetic CSV with strict quoting and a single validated header row. */
export function parseCsv(input: string): CsvPreview {
  const text = input.replace(/^\uFEFF/, "")
  if (text.trim().length === 0) {
    return { header: [], rows: [], errors: [{ source_row: 1, code: "EMPTY_FILE", message: "Berkas CSV kosong." }] }
  }
  let records: RecordSlice[]
  try { records = splitRecords(text) }
  catch (e: any) {
    return { header: [], rows: [], errors: [{ source_row: e.sourceRow ?? 1,
      code: e.message === "UNTERMINATED_QUOTE" ? "UNTERMINATED_QUOTE" : "CSV_STRUCTURE",
      message: "Kutipan CSV tidak ditutup." }] }
  }
  const nonEmpty = records.filter((r) => r.raw.trim().length > 0)
  const errors: CsvError[] = []
  const headerRecord = nonEmpty[0]
  if (!headerRecord) return { header: [], rows: [], errors: [{ source_row: 1, code: "EMPTY_FILE", message: "Berkas CSV kosong." }] }
  let header: string[] = []
  try { header = parseRecord(headerRecord.raw).map((h) => h.trim()) }
  catch (e: any) {
    errors.push({ source_row: headerRecord.line, code: e.code ?? "CSV_STRUCTURE", message: e.message ?? "Header CSV tidak valid." })
    return { header: [], rows: [], errors }
  }
  if (header.some((h) => h.length === 0)) {
    errors.push({ source_row: headerRecord.line, code: "EMPTY_HEADER", message: "Nama kolom kosong." })
    return { header, rows: [], errors }
  }
  if (new Set(header).size !== header.length) {
    errors.push({ source_row: headerRecord.line, code: "DUPLICATE_HEADER", message: "Nama kolom duplikat." })
    return { header, rows: [], errors }
  }
  const rows: CsvRow[] = []
  for (const rec of nonEmpty.slice(1)) {
    let fields: string[]
    try { fields = parseRecord(rec.raw) }
    catch (e: any) {
      errors.push({ source_row: rec.line, code: e.code ?? "CSV_STRUCTURE", message: e.message ?? "Baris CSV tidak valid." })
      continue
    }
    if (fields.length !== header.length) {
      errors.push({ source_row: rec.line, code: "COLUMN_COUNT_MISMATCH", message: "Jumlah kolom tidak cocok dengan header." })
      continue
    }
    const values: Record<string, string> = {}
    header.forEach((h, i) => { values[h] = fields[i] })
    rows.push({ source_row: rec.line, values })
  }
  if (errors.length > 0) return { header, rows, errors }
  return { header, rows, errors: [] }
}
