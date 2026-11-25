/** Minimal strict CSV reader for synthetic W05 fixtures. No third-party parser dependency. */

export interface CsvRow { source_row: number; values: Record<string, string> }
export interface CsvError { source_row: number; code: string; message: string }
export interface CsvPreview {
  header: string[]
  rows: CsvRow[]
  errors: CsvError[]
}

function splitRecords(text: string): Array<{ line: number; raw: string }> {
  return text.split(/\r\n|\n|\r/).map((raw, i) => ({ line: i + 1, raw }))
}

function isBalanced(raw: string): boolean {
  let quoted = false
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] !== '"') continue
    if (quoted && raw[i + 1] === '"') { i++; continue }
    quoted = !quoted
  }
  return !quoted
}

function parseRecord(raw: string): string[] {
  const values: string[] = []
  let field = ""
  let quoted = false
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch === '"') {
      if (quoted && raw[i + 1] === '"') { field += '"'; i++; continue }
      quoted = !quoted
      continue
    }
    if (ch === "," && !quoted) { values.push(field); field = ""; continue }
    field += ch
  }
  values.push(field)
  return values
}

/** Parse a synthetic CSV with strict quoting and a single validated header row. */
export function parseCsv(input: string): CsvPreview {
  const text = input.replace(/^\uFEFF/, "")
  const records = splitRecords(text)
  const unterminated = records.find((r) => !isBalanced(r.raw))
  if (unterminated) {
    return { header: [], rows: [], errors: [{ source_row: unterminated.line, code: "UNTERMINATED_QUOTE", message: "Kutipan CSV tidak ditutup." }] }
  }
  const nonEmpty = records.filter((r) => r.raw.trim().length > 0)
  if (nonEmpty.length === 0) return { header: [], rows: [], errors: [{ source_row: 1, code: "EMPTY_FILE", message: "Berkas CSV kosong." }] }
  const header = parseRecord(nonEmpty[0].raw).map((h) => h.trim())
  if (header.some((h) => h.length === 0)) {
    return { header, rows: [], errors: [{ source_row: nonEmpty[0].line, code: "EMPTY_HEADER", message: "Nama kolom kosong." }] }
  }
  if (new Set(header).size !== header.length) {
    return { header, rows: [], errors: [{ source_row: nonEmpty[0].line, code: "DUPLICATE_HEADER", message: "Nama kolom duplikat." }] }
  }
  const rows: CsvRow[] = []
  const errors: CsvError[] = []
  for (const rec of nonEmpty.slice(1)) {
    const fields = parseRecord(rec.raw)
    if (fields.length !== header.length) {
      errors.push({ source_row: rec.line, code: "COLUMN_COUNT_MISMATCH", message: "Jumlah kolom tidak cocok dengan header." })
      continue
    }
    const values: Record<string, string> = {}
    header.forEach((h, i) => { values[h] = fields[i] })
    rows.push({ source_row: rec.line, values })
  }
  return { header, rows, errors }
}
