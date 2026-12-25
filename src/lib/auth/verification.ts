/**
 * Status verifikasi email akun Stadione.
 *
 * Akun boleh dipakai langsung setelah masuk. Verifikasi hanya diwajibkan untuk tiga aksi:
 * tarik tunai, tukar poin, dan memakai kode promo. Pengecekan HARUS dilakukan di server
 * (lihat `requireVerified`), tampilan hanya mengikuti.
 *
 * Terverifikasi bila:
 *  - email sudah dikonfirmasi lewat tautan (`email_confirmed_at` terisi), atau
 *  - masuk lewat Google (Google sudah memverifikasi emailnya).
 * `user_metadata` sengaja TIDAK dipakai: pengguna bisa mengubahnya sendiri.
 */
export interface VerifiableUser {
  email_confirmed_at?: string | null
  app_metadata?: { provider?: string; providers?: string[] } | null
  identities?: { provider?: string; identity_data?: { email_verified?: boolean } | null }[] | null
}

export type VerificationReason = "email" | "google" | null

export function verificationReason(u: VerifiableUser | null | undefined): VerificationReason {
  if (!u) return null
  if (u.email_confirmed_at) return "email"
  const googleIdentity = (u.identities || []).some((i) => i.provider === "google" && i.identity_data?.email_verified !== false)
  const googleMeta = u.app_metadata?.provider === "google" || (u.app_metadata?.providers || []).includes("google")
  return googleIdentity || (googleMeta && !(u.identities || []).length) ? "google" : null
}

export const isVerified = (u: VerifiableUser | null | undefined) => verificationReason(u) !== null

/** Isi respons 403 yang sama untuk semua aksi yang butuh verifikasi, supaya tampilan bisa mengenalinya lewat `code`. */
export const NOT_VERIFIED_BODY = {
  code: "EMAIL_NOT_VERIFIED",
  error: "Verifikasi email kamu dulu untuk memakai promo, menukar poin, atau menarik saldo. Cek email kamu atau kirim ulang tautannya.",
} as const
