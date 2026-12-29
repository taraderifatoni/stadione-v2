import { RELATIONSHIPS, type EnrollInput } from "./academy-enroll.ts"

/** Pesan pembuka chat "tanya biaya" ke admin: hanya yang dibutuhkan admin untuk membuat penawaran sesuai usia. */
export function inquiryMessage(programName: string, ageRangeText: string, ageGroup: string | null, v: EnrollInput): string {
  const who = v.filler === "pemain" ? "Pemain sendiri" : `Orang tua / wali (${RELATIONSHIPS.find((r) => r.value === v.relationship)?.label ?? v.relationship})`
  const lines = [
    `Halo admin, saya ingin tahu biaya ${programName}.`,
    `Program: ${programName} (${ageRangeText})`,
    `Yang mengisi: ${who}`,
    `Nama pemain: ${v.childName}`,
    `Tanggal lahir: ${v.birthDate}${ageGroup ? ` (${ageGroup})` : ""}`,
    `WhatsApp: ${v.contactWhatsapp ?? "-"}`,
  ]
  if (v.guardianName) lines.push(`Orang tua / wali: ${v.guardianName}`)
  lines.push("Mohon info penawaran biaya sesuai usia.")
  return lines.join("\n")
}
