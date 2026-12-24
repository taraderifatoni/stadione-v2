export function fmtIdr(n: unknown): string {
  const v = Number(n)
  if (!Number.isFinite(v)) return "-"
  return "Rp " + Math.round(v).toLocaleString("id-ID")
}
