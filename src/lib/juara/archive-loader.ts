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

export interface ArchiveState {
  membership: ArchiveMembership | null
  playbooks: ArchivePlaybook[]
  error: string | null
  /** True when data could not be loaded; prevents an error from being shown as a true empty archive. */
  unavailable: boolean
}

const EMPTY: ArchiveState = { membership: null, playbooks: [], error: null, unavailable: false }

/** Single archive-load control flow. Tests inject fetchImpl; production passes the browser fetch. */
export async function loadArchive(fetchImpl: typeof fetch, signal?: AbortSignal): Promise<ArchiveState> {
  try {
    const meRes = await fetchImpl("/api/juara/v1/clubs/me", { cache: "no-store", signal })
    if (meRes.status === 401) {
      return { ...EMPTY, error: "Silakan masuk terlebih dahulu." }
    }
    if (!meRes.ok) {
      return { ...EMPTY, error: "Gagal memuat data klub.", unavailable: true }
    }
    const meBody = await meRes.json()
    const m = (meBody?.membership ?? null) as ArchiveMembership | null
    if (!m) return { ...EMPTY }
    const pbRes = await fetchImpl("/api/juara/v1/playbooks", { cache: "no-store", signal })
    if (!pbRes.ok) {
      return { membership: m, playbooks: [], error: "Gagal memuat arsip playbook.", unavailable: true }
    }
    const pbBody = await pbRes.json()
    if (!Array.isArray(pbBody?.playbooks)) {
      return { membership: m, playbooks: [], error: "Respons arsip tidak valid.", unavailable: true }
    }
    return { membership: m, playbooks: pbBody.playbooks as ArchivePlaybook[], error: null, unavailable: false }
  } catch {
    return { ...EMPTY, error: "Gagal memuat data. Coba lagi.", unavailable: true }
  }
}
