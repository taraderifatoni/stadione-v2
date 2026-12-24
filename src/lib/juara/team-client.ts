import type { JuaraRole } from "./rbac.ts"

export interface TeamRoleOption {
  value: JuaraRole
  label: string
  description: string
}

export interface TeamMember {
  email: string
  role: string
  status: string
}

export interface MemberStatusMeta {
  label: string
  tone: "active" | "pending" | "muted"
}

export const FEATURE_COMING_SOON_MESSAGE = "Fitur undangan segera hadir"

export const TEAM_ROLES: readonly TeamRoleOption[] = [
  {
    value: "OWNER",
    label: "Pemilik klub",
    description: "Akses penuh ke visi klub, playbook, proyeksi keuangan, dan pengelolaan tim.",
  },
  {
    value: "CEO",
    label: "CEO",
    description: "Mengawal arah klub, melihat proyeksi keuangan, dan dapat mengundang anggota tim.",
  },
  {
    value: "SPORTING_DIRECTOR",
    label: "Direktur olahraga",
    description: "Menyusun visi teknis, playbook musim, serta perencanaan komposisi skuad.",
  },
  {
    value: "HEAD_COACH",
    label: "Pelatih kepala",
    description: "Mengelola daftar skuad, kebutuhan taktik, dan membaca playbook resmi klub.",
  },
  {
    value: "FINANCE_CONTROLLER",
    label: "Keuangan",
    description: "Memantau arus kas bulanan, batas biaya skuad, dan persetujuan anggaran.",
  },
  {
    value: "CLUB_SECRETARY",
    label: "Sekretaris klub",
    description: "Membantu administrasi daftar pemain serta arsip dokumen playbook klub.",
  },
] as const

const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  TEAM_ROLES.map((item) => [item.value, item.label])
)

const VALID_ROLE_SET = new Set<string>(TEAM_ROLES.map((item) => item.value))
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const RAW_CODE_RE = /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/

export function isValidTeamRole(value: string): value is JuaraRole {
  return VALID_ROLE_SET.has(value)
}

export function roleLabel(role: string | null | undefined): string {
  if (typeof role !== "string") return "Anggota tim"
  const trimmed = role.trim()
  if (!trimmed) return "Anggota tim"
  const upper = trimmed.toUpperCase()
  if (ROLE_LABELS[upper]) return ROLE_LABELS[upper]
  if (RAW_CODE_RE.test(upper)) {
    const words = upper.toLowerCase().split("_").filter(Boolean)
    return words.length ? words[0].charAt(0).toUpperCase() + words[0].slice(1) + (words.length > 1 ? ` ${words.slice(1).join(" ")}` : "") : "Anggota tim"
  }
  return trimmed
}

export function roleDescription(role: JuaraRole): string {
  return TEAM_ROLES.find((item) => item.value === role)?.description ?? ""
}

export function memberStatusMeta(status: string | null | undefined): MemberStatusMeta {
  const key = typeof status === "string" ? status.trim().toLowerCase() : ""
  if (key === "active" || key === "accepted") {
    return { label: "Aktif", tone: "active" }
  }
  if (key === "invited" || key === "pending") {
    return { label: "Menunggu bergabung", tone: "pending" }
  }
  if (key === "revoked") {
    return { label: "Dicabut", tone: "muted" }
  }
  if (key === "expired") {
    return { label: "Kedaluwarsa", tone: "muted" }
  }
  return { label: "Menunggu konfirmasi", tone: "pending" }
}

export type FetchLikeResponse = {
  ok: boolean
  status: number
  json: () => Promise<unknown>
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<FetchLikeResponse>

export type LoadMembersResult =
  | { state: "ready"; members: TeamMember[] }
  | { state: "forbidden"; message: string }
  | { state: "coming_soon"; message: string }
  | { state: "unauthorized"; message: string }
  | { state: "error"; message: string }

export type InviteMemberResult =
  | { ok: true; message: string }
  | {
      ok: false
      kind: "coming_soon" | "forbidden" | "unauthorized" | "conflict" | "validation" | "error"
      message: string
    }

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isTeamMember(value: unknown): value is TeamMember {
  return (
    isObject(value) &&
    typeof value.email === "string" &&
    value.email.trim().length > 0 &&
    typeof value.role === "string" &&
    typeof value.status === "string"
  )
}

async function readJsonSafely(res: FetchLikeResponse): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await res.json()
    return isObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

export async function fetchTeamMembers(fetchImpl: FetchLike): Promise<LoadMembersResult> {
  let res: FetchLikeResponse
  try {
    res = await fetchImpl("/api/juara/v1/members", { cache: "no-store" })
  } catch {
    return {
      state: "error",
      message: "Koneksi terganggu. Daftar tim belum dapat dimuat saat ini.",
    }
  }

  if (res.status === 501 || res.status === 404) {
    return { state: "coming_soon", message: FEATURE_COMING_SOON_MESSAGE }
  }
  if (res.status === 401) {
    return {
      state: "unauthorized",
      message: "Sesi Anda telah berakhir. Silakan masuk kembali untuk membuka halaman Tim.",
    }
  }
  if (res.status === 403) {
    return {
      state: "forbidden",
      message:
        "Halaman pengelolaan tim hanya dapat diakses oleh Pemilik klub dan CEO. Hubungi Pemilik klub atau CEO bila perlu menambahkan anggota baru.",
    }
  }
  if (!res.ok) {
    return {
      state: "error",
      message: "Daftar anggota tim belum dapat dimuat saat ini. Coba muat ulang.",
    }
  }

  const body = await readJsonSafely(res)
  if (!body || !Array.isArray(body.members) || !body.members.every(isTeamMember)) {
    return {
      state: "error",
      message: "Data daftar tim belum dapat diverifikasi. Coba muat ulang halaman.",
    }
  }

  return { state: "ready", members: body.members }
}

export async function submitTeamInvite(
  input: { email: string; role: string },
  fetchImpl: FetchLike
): Promise<InviteMemberResult> {
  const email = input.email.trim().toLowerCase()
  if (!EMAIL_RE.test(email)) {
    return {
      ok: false,
      kind: "validation",
      message: "Masukkan alamat email yang valid, misalnya pelatih@klub.id.",
    }
  }
  if (!isValidTeamRole(input.role)) {
    return {
      ok: false,
      kind: "validation",
      message: "Pilih salah satu peran pengurus dari daftar yang tersedia.",
    }
  }

  let res: FetchLikeResponse
  try {
    res = await fetchImpl("/api/juara/v1/members/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role: input.role }),
    })
  } catch {
    return {
      ok: false,
      kind: "error",
      message: "Koneksi terganggu. Undangan belum dapat dikirim, coba lagi.",
    }
  }

  if (res.status === 501 || res.status === 404) {
    return { ok: false, kind: "coming_soon", message: FEATURE_COMING_SOON_MESSAGE }
  }
  if (res.status === 401) {
    return {
      ok: false,
      kind: "unauthorized",
      message: "Sesi Anda telah berakhir. Silakan masuk kembali untuk mengirim undangan.",
    }
  }
  if (res.status === 403) {
    const message =
      input.role === "OWNER"
        ? "Hanya Pemilik klub yang dapat menambahkan Pemilik klub lain. Pilih peran lain atau hubungi Pemilik klub."
        : "Peran Anda belum memiliki izin untuk mengundang anggota tim. Hubungi Pemilik klub atau CEO Anda."
    return { ok: false, kind: "forbidden", message }
  }

  const body = await readJsonSafely(res)

  if (res.status === 409) {
    const code = typeof body?.code === "string" ? body.code : ""
    if (code === "OTHER_CLUB") {
      return { ok: false, kind: "conflict", message: "Email ini sudah tergabung di klub lain." }
    }
    if (code === "ALREADY_MEMBER") {
      return { ok: false, kind: "conflict", message: "Email ini sudah ada di tim klub Anda." }
    }
    return {
      ok: false,
      kind: "conflict",
      message: "Email ini tidak dapat diundang karena sudah terdaftar.",
    }
  }

  if (res.status === 400) {
    return {
      ok: false,
      kind: "validation",
      message: "Periksa kembali alamat email dan peran yang dipilih.",
    }
  }

  if (!res.ok) {
    return {
      ok: false,
      kind: "error",
      message: "Undangan belum dapat dikirim saat ini. Silakan coba beberapa saat lagi.",
    }
  }

  if (body?.ok !== true) {
    return {
      ok: false,
      kind: "error",
      message: "Konfirmasi undangan belum diterima. Coba muat ulang daftar tim.",
    }
  }

  return {
    ok: true,
    message: `Undangan untuk ${email} sebagai ${roleLabel(input.role)} telah dikirim.`,
  }
}
