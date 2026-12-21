export interface ArchiveMembership { clubId: string; role: string; clubName: string }
export interface ArchivePlaybook {
  id: string
  version_name: string | null
  horizon_years: number
  target_sporting_outcome: string
  tactical_dna_type: string
  status: string
  created_at: string
}

/** Distinct, mutually exclusive archive states. Only `empty` may claim a true empty archive. */
export type ArchiveStatus = "unauthorized" | "no_club" | "unavailable" | "empty" | "ready"

export interface ArchiveState {
  status: ArchiveStatus
  membership: ArchiveMembership | null
  playbooks: ArchivePlaybook[]
  error: string | null
  unavailable: boolean
}

const ROLES = new Set(["OWNER", "CEO", "SPORTING_DIRECTOR", "HEAD_COACH", "FINANCE_CONTROLLER", "CLUB_SECRETARY"])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function validMembership(value: unknown): value is ArchiveMembership {
  if (!value || typeof value !== "object") return false
  const m = value as Record<string, unknown>
  return typeof m.clubId === "string" && UUID.test(m.clubId)
    && typeof m.role === "string" && ROLES.has(m.role)
    && typeof m.clubName === "string" && m.clubName.length > 0
}

function validPlaybook(value: unknown): value is ArchivePlaybook {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const p = value as Record<string, unknown>
  return typeof p.id === "string" && UUID.test(p.id)
    && (p.version_name === null || typeof p.version_name === "string")
    && (p.horizon_years === 1 || p.horizon_years === 3)
    && typeof p.target_sporting_outcome === "string" && p.target_sporting_outcome.length > 0
    && typeof p.tactical_dna_type === "string" && p.tactical_dna_type.length > 0
    && typeof p.status === "string" && p.status.length > 0
    && typeof p.created_at === "string" && !Number.isNaN(Date.parse(p.created_at))
}

/** Single archive-load control flow. Tests inject fetchImpl; production passes the browser fetch. */
export async function loadArchive(fetchImpl: typeof fetch, signal?: AbortSignal): Promise<ArchiveState> {
  const unauth = (): ArchiveState => ({
    status: "unauthorized", membership: null, playbooks: [],
    error: "Silakan masuk terlebih dahulu.", unavailable: false,
  })
  const unavailable = (message: string, membership: ArchiveMembership | null = null): ArchiveState => ({
    status: "unavailable", membership, playbooks: [], error: message, unavailable: true,
  })
  try {
    const meRes = await fetchImpl("/api/juara/v1/clubs/me", { cache: "no-store", signal })
    if (meRes.status === 401) return unauth()
    if (!meRes.ok) return unavailable("Gagal memuat data klub.")
    let meBody: unknown
    try { meBody = await meRes.json() } catch { return unavailable("Respons data klub tidak valid.") }
    if (!meBody || typeof meBody !== "object" || (meBody as Record<string, unknown>).ok !== true) {
      return unavailable("Respons data klub tidak valid.")
    }
    const rawMembership = (meBody as Record<string, unknown>).membership
    if (rawMembership === null) {
      return { status: "no_club", membership: null, playbooks: [], error: null, unavailable: false }
    }
    if (!validMembership(rawMembership)) return unavailable("Data keanggotaan klub tidak valid.")
    const membership = rawMembership
    const pbRes = await fetchImpl("/api/juara/v1/playbooks", { cache: "no-store", signal })
    if (!pbRes.ok) return unavailable("Gagal memuat arsip playbook.", membership)
    let pbBody: unknown
    try { pbBody = await pbRes.json() } catch { return unavailable("Respons arsip tidak valid.", membership) }
    if (!pbBody || typeof pbBody !== "object" || !Array.isArray((pbBody as Record<string, unknown>).playbooks)) {
      return unavailable("Respons arsip tidak valid.", membership)
    }
    const rows = (pbBody as Record<string, unknown>).playbooks as unknown[]
    if (!rows.every(validPlaybook)) return unavailable("Baris arsip tidak valid.", membership)
    const playbooks = rows as ArchivePlaybook[]
    return playbooks.length === 0
      ? { status: "empty", membership, playbooks: [], error: null, unavailable: false }
      : { status: "ready", membership, playbooks, error: null, unavailable: false }
  } catch {
    return unavailable("Gagal memuat data. Coba lagi.")
  }
}
