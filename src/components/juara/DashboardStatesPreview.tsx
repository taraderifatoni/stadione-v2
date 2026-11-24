"use client"

import { useState } from "react"
import JuaraDashboardView, { type Membership, type Playbook, type LoadState } from "./JuaraDashboardView"

type Mode = "loading" | "error" | "empty" | "data" | "club-error" | "playbook-error"

const FIXTURE_PLAYBOOKS: Playbook[] = [
  { id: "pb1", version_name: "Visi 2026/27", target_sporting_outcome: "Stabilitas skuad",
    status: "DRAFT", created_at: "2026-11-12T00:00:00Z" },
  { id: "pb2", version_name: "Playbook Liga 2", target_sporting_outcome: "Efisiensi biaya",
    status: "FINAL", created_at: "2026-11-18T00:00:00Z" },
]

/** Controlled fixture data for the REAL dashboard view. Not authenticated tenant evidence. */
export default function DashboardStatesPreview() {
  const [mode, setMode] = useState<Mode>("error")
  const clubState: LoadState = mode === "loading" ? "loading" : (mode === "error" || mode === "club-error") ? "unavailable" : "ready"
  const playbookState: LoadState = mode === "loading" ? "loading" : (mode === "error" || mode === "playbook-error") ? "unavailable" : "ready"
  const membership: Membership = (mode === "data" || mode === "playbook-error")
    ? { clubId: "06f814b3-6c1d-4ac2-8e5c-f160be4521bd", role: "OWNER",
        clubName: "QA Club", leagueTier: "LIGA_2" }
    : null
  const playbooks: Playbook[] = (mode === "data" || mode === "club-error") ? FIXTURE_PLAYBOOKS : []

  return (
    <main className="ju-content ju-preview-shell">
      <div className="ju-preview-toolbar" aria-label="Kontrol fixture visual">
        {(["loading", "error", "empty", "data", "club-error", "playbook-error"] as Mode[]).map((m) => (
          <button key={m} className="ju-btn" aria-pressed={mode === m}
            data-active={mode === m} onClick={() => setMode(m)}>{m}</button>
        ))}
      </div>
      <JuaraDashboardView
        membership={membership}
        playbooks={playbooks}
        clubState={clubState}
        playbookState={playbookState}
        error={mode.includes("error") ? "Sebagian data belum tersedia. Silakan coba lagi." : null}
        loading={mode === "loading"}
        onRetry={() => { setMode("loading"); setTimeout(() => setMode("data"), 600) }}
      />
    </main>
  )
}
