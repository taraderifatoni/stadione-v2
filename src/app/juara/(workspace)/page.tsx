"use client"

import { useCallback, useEffect, useState } from "react"
import { loadDashboard } from "@/lib/juara/dashboard-state"
import JuaraDashboardView, {
  type Membership, type Playbook, type LoadState,
} from "@/components/juara/JuaraDashboardView"

export default function JuaraDashboard() {
  const [membership, setMembership] = useState<Membership>(null)
  const [playbooks, setPlaybooks] = useState<Playbook[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [clubState, setClubState] = useState<LoadState>("loading")
  const [playbookState, setPlaybookState] = useState<LoadState>("loading")

  const load = useCallback(async () => {
    setLoading(true)
    setClubState("loading")
    setPlaybookState("loading")
    setError(null)
    const result = await loadDashboard((url) => fetch(url, { cache: "no-store" }))
    setMembership(result.membership)
    setPlaybooks(result.playbooks)
    setClubState(result.clubState)
    setPlaybookState(result.playbookState)
    setError(result.errors.length ? "Data belum bisa diverifikasi. Muat ulang halaman." : null)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  return (
    <JuaraDashboardView
      membership={membership}
      playbooks={playbooks}
      clubState={clubState}
      playbookState={playbookState}
      error={error}
      loading={loading}
      onRetry={() => void load()}
    />
  )
}
