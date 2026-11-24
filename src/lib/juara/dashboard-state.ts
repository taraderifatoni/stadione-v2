export type LoadState = "loading" | "ready" | "unavailable"

export interface DashboardResult {
  membership: any | null
  playbooks: any[]
  clubState: LoadState
  playbookState: LoadState
  errors: string[]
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
    if (typeof body !== "object" || body === null || !("membership" in body)) throw new Error("malformed clubs payload")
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
    if (typeof body !== "object" || body === null || !Array.isArray(body.playbooks)) throw new Error("malformed playbooks payload")
    playbooks = body.playbooks
    playbookState = "ready"
  } catch {
    playbookState = "unavailable"
    errors.push("playbook")
  }

  return { membership, playbooks, clubState, playbookState, errors }
}
