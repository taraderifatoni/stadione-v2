/** Bank tujuan pencairan. Dipilih dari daftar, bukan diketik. */
export const BANKS: Record<string, string> = {
  bca: "BCA", mandiri: "Mandiri", bni: "BNI", bri: "BRI", bsi: "BSI (Bank Syariah Indonesia)",
  cimb: "CIMB Niaga", permata: "Permata", danamon: "Danamon", btn: "BTN", jago: "Bank Jago",
  seabank: "SeaBank", jenius: "Jenius (BTPN)", neo: "Neo Commerce", muamalat: "Muamalat",
}

/** Hanya empat digit terakhir yang terlihat. */
export function maskAccountNumber(n: string): string {
  const d = n.replace(/\D/g, "")
  return d.length <= 4 ? d : `${"•".repeat(Math.min(d.length - 4, 12))}${d.slice(-4)}`
}

export function parseAccountNumber(v: unknown): string | null {
  const d = String(v ?? "").replace(/[\s-]/g, "")
  return /^[0-9]{6,20}$/.test(d) ? d : null
}
