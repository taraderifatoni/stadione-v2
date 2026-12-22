import type { SupabaseClient, User } from "@supabase/supabase-js"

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

export interface ProfileRow {
  full_name: string
  birth_date: string | null
  gender: Gender | null
  province_code: string | null
  city: string | null
  onboarded_at: string | null
  onboarding_skipped: boolean
}

export const EMPTY_PROFILE: ProfileData = { fullName: "", birthDate: "", gender: "", provinceCode: "", city: "" }

const COLUMNS = "full_name,birth_date,gender,province_code,city,onboarded_at,onboarding_skipped"

/** Baca profil sendiri. `error` terisi bila tabel belum ada atau gagal (jangan paksa onboarding saat itu). */
export async function fetchProfile(supabase: SupabaseClient, userId: string): Promise<{ row: ProfileRow | null; error: boolean }> {
  const { data, error } = await supabase.from("user_profiles").select(COLUMNS).eq("user_id", userId).maybeSingle()
  return { row: (data as ProfileRow | null) ?? null, error: !!error }
}

/** Nama dari akun (Google mengisi nama) dipakai sebagai nilai awal formulir. */
export function toFormData(user: User | null, row: ProfileRow | null): ProfileData {
  const m = (user?.user_metadata || {}) as Record<string, unknown>
  return {
    fullName: row?.full_name || String(m.full_name || m.name || ""),
    birthDate: row?.birth_date || "",
    gender: row?.gender || "",
    provinceCode: row?.province_code || "",
    city: row?.city || "",
  }
}

/** Perlu onboarding bila belum ada baris, atau belum selesai dan belum dilewati. */
export function needsOnboarding(res: { row: ProfileRow | null; error: boolean }): boolean {
  if (res.error) return false
  return !res.row || (!res.row.onboarded_at && !res.row.onboarding_skipped)
}

/** Akun dengan Google tanpa kata sandi tidak punya identitas email. */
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

/** Simpan profil lengkap. Nama juga disalin ke metadata akun supaya menu profil menampilkannya. */
export async function saveProfile(supabase: SupabaseClient, userId: string, p: ProfileData, provinceName: string): Promise<boolean> {
  const { error } = await supabase.from("user_profiles").upsert({
    user_id: userId,
    full_name: p.fullName.trim(),
    birth_date: p.birthDate,
    gender: p.gender,
    province_code: p.provinceCode || null,
    province: p.provinceCode ? provinceName : null,
    city: p.provinceCode && p.city ? p.city : null,
    onboarded_at: new Date().toISOString(),
  })
  if (error) return false
  await supabase.auth.updateUser({ data: { full_name: p.fullName.trim(), name: p.fullName.trim() } })
  return true
}

export async function skipOnboarding(supabase: SupabaseClient, userId: string): Promise<void> {
  await supabase.from("user_profiles").upsert({ user_id: userId, onboarding_skipped: true })
}
