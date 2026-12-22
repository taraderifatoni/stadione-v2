import type { User } from "@supabase/supabase-js"

export type Gender = "male" | "female" | "undisclosed"

export const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Laki-laki" },
  { value: "female", label: "Perempuan" },
  { value: "undisclosed", label: "Tidak ingin menyebutkan" },
]

export const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]

export interface ProfileData {
  fullName: string
  birthDate: string // YYYY-MM-DD atau ""
  gender: Gender | ""
  provinceCode: string
  city: string
}

export function readProfile(user: User | null): ProfileData {
  const m = (user?.user_metadata || {}) as Record<string, unknown>
  const addr = (m.address || {}) as Record<string, unknown>
  return {
    fullName: String(m.full_name || m.name || ""),
    birthDate: typeof m.birth_date === "string" ? m.birth_date : "",
    gender: m.gender === "male" || m.gender === "female" || m.gender === "undisclosed" ? m.gender : "",
    provinceCode: typeof addr.province_code === "string" ? addr.province_code : "",
    city: typeof addr.city === "string" ? addr.city : "",
  }
}

/** Sudah menyelesaikan atau melewati onboarding. */
export function needsOnboarding(user: User | null): boolean {
  const m = (user?.user_metadata || {}) as Record<string, unknown>
  return !!user && !m.onboarded_at && !m.onboarding_skipped
}

/** Akun dengan Google tanpa kata sandi: identitas email belum ada. */
export function hasPassword(user: User | null): boolean {
  return !!user?.identities?.some((i) => i.provider === "email")
}

export function validateProfile(p: ProfileData): string | null {
  if (p.fullName.trim().length < 2) return "Nama lengkap minimal 2 huruf."
  if (!p.birthDate) return "Pilih tanggal lahir."
  const d = new Date(p.birthDate + "T00:00:00Z")
  if (Number.isNaN(d.getTime()) || d > new Date()) return "Tanggal lahir tidak valid."
  if (!p.gender) return "Pilih jenis kelamin."
  return null
}

/** Payload untuk supabase.auth.updateUser({ data }). */
export function toMetadata(p: ProfileData, provinceName: string) {
  return {
    full_name: p.fullName.trim(),
    name: p.fullName.trim(),
    birth_date: p.birthDate,
    gender: p.gender,
    address: p.provinceCode ? { province_code: p.provinceCode, province: provinceName, city: p.city } : null,
    onboarded_at: new Date().toISOString(),
  }
}
