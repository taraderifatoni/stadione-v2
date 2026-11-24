export type LoadState = "loading" | "ready" | "unavailable"

export interface DashboardResult {
  membership: any | null
  playbooks: any[]
  clubState: LoadState
  playbookState: LoadState
  errors: string[]
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
function validMembership(value: unknown): boolean {
  return value === null || (object(value) &&
    ["clubId", "clubName", "role"].every(key => typeof value[key] === "string" && (value[key] as string).trim().length > 0) &&
    (value.leagueTier === null || typeof value.leagueTier === "string"))
}
function validPlaybook(value: unknown): boolean {
  return object(value) && typeof value.id === "string" && value.id.length > 0 &&
    (value.version_name === null || typeof value.version_name === "string") &&
    typeof value.target_sporting_outcome === "string" && typeof value.status === "string" &&
    typeof value.created_at === "string" && Number.isFinite(Date.parse(value.created_at))
}

/** Pure loader: every fetch is injected; no ambient state, no cookies, no production URL. */
export async function loadDashboard(
  fetchImpl: (url: string) => Promise<{ ok: boolean; json: () => Promise<any> }>
): Promise<DashboardResult> {
  let membership: any | null = null
  let playbooks: any[] = []
  let clubState: LoadState = "loading"
  let playbookState: LoadState = "loading"
  const errors: string[] = []

  try {
    const res = await fetchImpl("/api/juara/v1/clubs/me")
    if (!res.ok) throw new Error("club fetch failed")
    const body = await res.json()
    if (typeof body !== "object" || body === null || !("membership" in body) || !validMembership(body.membership)) throw new Error("malformed clubs payload")
    membership = body.membership ?? null
    clubState = "ready"
  } catch {
    clubState = "unavailable"
    errors.push("club")
  }

  try {
    const res = await fetchImpl("/api/juara/v1/playbooks")
    if (!res.ok) throw new Error("playbook fetch failed")
    const body = await res.json()
    if (typeof body !== "object" || body === null || !Array.isArray(body.playbooks) || !body.playbooks.every(validPlaybook)) throw new Error("malformed playbooks payload")
    playbooks = body.playbooks
    playbookState = "ready"
  } catch {
    playbookState = "unavailable"
    errors.push("playbook")
  }

  return { membership, playbooks, clubState, playbookState, errors }
}
