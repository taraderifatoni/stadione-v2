// Safe CSV builder: quotes every field, neutralises spreadsheet formulas.
export function csvField(v: unknown): string {
  let s = String(v ?? "")
  // Prevent CSV/formula injection for cells beginning with = + - @ tab or CR.
  if (/^[\s]*[=+@-]/.test(s)) s = "'" + s
  return '"' + s.replaceAll('"', '""') + '"'
}
export function csvRow(cells: unknown[]): string {
  return cells.map(csvField).join(",")
}
export function csvDocument(rows: unknown[][]): string {
  return "\uFEFF" + rows.map(csvRow).join("\r\n")
}

export function rosterCsv(orderId: string, rows: Array<{ name: string; number: string; size: string; qty: number }>) {
  return csvDocument([
    ["Rekap produksi (bukan pola potong)", "Stadione Merch"],
    ["ID pesanan", orderId],
    ["Nama", "Nomor", "Ukuran", "Jumlah"],
    ...rows.map(r => [r.name, r.number, r.size, r.qty]),
  ])
}
