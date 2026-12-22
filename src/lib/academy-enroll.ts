export const GENDERS = [
  { value: "male", label: "Laki-laki" },
  { value: "female", label: "Perempuan" },
] as const

export const RELATIONSHIPS = [
  { value: "ayah", label: "Ayah" },
  { value: "ibu", label: "Ibu" },
  { value: "wali", label: "Wali" },
] as const

/** Kelompok umur (U-xx) dari tanggal lahir, dihitung pada tanggal `today` (YYYY-MM-DD). */
export function ageGroupFromBirthDate(birthDate: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null
  const by = Number(birthDate.slice(0, 4))
  const ty = Number(today.slice(0, 4))
  const age = ty - by - (today.slice(5) < birthDate.slice(5) ? 1 : 0)
  if (!Number.isFinite(age) || age < 3 || age > 18) return null
  return `U-${age + 1}`
}

export interface EnrollInput {
  programId: string
  childName: string
  birthDate: string
  gender: string
  relationship: string
}

export function validateEnrollInput(b: any, today: string): { ok: true; value: EnrollInput } | { ok: false; error: string } {
  const childName = typeof b?.childName === "string" ? b.childName.trim().replace(/\s+/g, " ") : ""
  if (childName.length < 2 || childName.length > 80) return { ok: false, error: "Nama anak 2-80 karakter" }
  if (!/^[\p{L}\p{M}' .-]+$/u.test(childName)) return { ok: false, error: "Nama anak hanya boleh huruf" }
  if (typeof b?.programId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.programId)) return { ok: false, error: "Program tidak valid" }
  if (!ageGroupFromBirthDate(String(b?.birthDate || ""), today)) return { ok: false, error: "Tanggal lahir anak harus usia 3-18 tahun" }
  if (!GENDERS.some(g => g.value === b?.gender)) return { ok: false, error: "Pilih jenis kelamin" }
  if (!RELATIONSHIPS.some(r => r.value === b?.relationship)) return { ok: false, error: "Pilih hubungan dengan anak" }
  return { ok: true, value: { programId: b.programId, childName, birthDate: b.birthDate, gender: b.gender, relationship: b.relationship } }
}
