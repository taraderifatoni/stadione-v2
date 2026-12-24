"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  UserPlus,
  Users,
} from "lucide-react"
import type { JuaraRole } from "@/lib/juara/rbac"
import {
  TEAM_ROLES,
  fetchTeamMembers,
  memberStatusMeta,
  roleDescription,
  roleLabel,
  submitTeamInvite,
  type LoadMembersResult,
  type TeamMember,
} from "@/lib/juara/team-client"
import "./team.css"

type PageStatus =
  | { state: "loading" }
  | LoadMembersResult

export default function JuaraTeamPage() {
  const [pageStatus, setPageStatus] = useState<PageStatus>({ state: "loading" })
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<JuaraRole>("HEAD_COACH")
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error" | "info"
    message: string
  } | null>(null)

  const loadMembers = useCallback(async () => {
    setPageStatus({ state: "loading" })
    const result = await fetchTeamMembers((url, init) => fetch(url, init))
    setPageStatus(result)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadMembers())
  }, [loadMembers])

  async function handleInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitting(true)
    setFeedback(null)

    const result = await submitTeamInvite({ email, role }, (url, init) => fetch(url, init))
    setSubmitting(false)

    if (result.ok) {
      setEmail("")
      setFeedback({ tone: "success", message: result.message })
      const refreshed = await fetchTeamMembers((url, init) => fetch(url, init))
      if (refreshed.state === "ready") {
        setPageStatus(refreshed)
      }
      return
    }

    setFeedback({
      tone: result.kind === "coming_soon" ? "info" : "error",
      message: result.message,
    })
  }

  const members: TeamMember[] = pageStatus.state === "ready" ? pageStatus.members : []
  const activeCount = members.filter((m) => memberStatusMeta(m.status).tone === "active").length
  const pendingCount = members.filter((m) => memberStatusMeta(m.status).tone === "pending").length

  return (
    <div className="jt-page">
      <header className="jt-head">
        <div>
          <p className="jt-kicker">Kolaborasi klub</p>
          <h2 className="jt-title">
            Tim Klub<span>.</span>
          </h2>
          <p className="jt-sub">
            Atur pengurus yang terhubung ke ruang kerja klub Anda dan kirim undangan sesuai peran.
          </p>
        </div>

        {pageStatus.state === "ready" && (
          <button
            type="button"
            className="jt-btn jt-btn-sm"
            onClick={() => void loadMembers()}
          >
            <RefreshCw size={15} aria-hidden="true" /> Muat ulang
          </button>
        )}
      </header>

      {pageStatus.state === "loading" && (
        <div className="jt-card" role="status" aria-live="polite">
          <div className="jt-card-head">
            <h3 className="jt-card-title">
              <Users size={18} aria-hidden="true" /> Memuat daftar tim
            </h3>
          </div>
          <div className="jt-skeleton-list" aria-hidden="true">
            <div className="jt-skeleton-row" />
            <div className="jt-skeleton-row" />
            <div className="jt-skeleton-row" />
          </div>
        </div>
      )}

      {pageStatus.state === "coming_soon" && (
        <section className="jt-state-box" role="status">
          <span className="jt-state-icon" aria-hidden="true">
            <Clock size={24} />
          </span>
          <h3>{pageStatus.message}</h3>
          <p>
            Pengelolaan anggota dan undangan pengurus klub sedang disiapkan agar segera dapat Anda
            gunakan.
          </p>
          <Link href="/juara" className="jt-btn">
            Kembali ke Ruang Direksi
          </Link>
        </section>
      )}

      {pageStatus.state === "forbidden" && (
        <section className="jt-state-box" role="status">
          <span className="jt-state-icon" aria-hidden="true">
            <Lock size={24} />
          </span>
          <h3>Akses terbatas</h3>
          <p>{pageStatus.message}</p>
          <Link href="/juara" className="jt-btn">
            Kembali ke Ruang Direksi
          </Link>
        </section>
      )}

      {pageStatus.state === "unauthorized" && (
        <section className="jt-state-box" role="alert">
          <span className="jt-state-icon" aria-hidden="true">
            <Lock size={24} />
          </span>
          <h3>Masuk terlebih dahulu</h3>
          <p>{pageStatus.message}</p>
          <Link href="/juara/login?next=/juara/team" className="jt-btn jt-btn-primary">
            Masuk ke Juara Lab
          </Link>
        </section>
      )}

      {pageStatus.state === "error" && (
        <section className="jt-state-box" role="alert">
          <span className="jt-state-icon" aria-hidden="true">
            <AlertCircle size={24} />
          </span>
          <h3>Daftar tim belum bisa dimuat</h3>
          <p>{pageStatus.message}</p>
          <button
            type="button"
            className="jt-btn jt-btn-primary"
            style={{ width: "auto" }}
            onClick={() => void loadMembers()}
          >
            <RefreshCw size={15} aria-hidden="true" /> Coba lagi
          </button>
        </section>
      )}

      {pageStatus.state === "ready" && (
        <>
          <section className="jt-stats" aria-label="Ringkasan anggota tim">
            <div className="jt-stat">
              <span className="jt-stat-label">Total anggota</span>
              <span className="jt-stat-val">{members.length}</span>
            </div>
            <div className="jt-stat">
              <span className="jt-stat-label">Aktif</span>
              <span className="jt-stat-val">{activeCount}</span>
            </div>
            <div className="jt-stat">
              <span className="jt-stat-label">Menunggu</span>
              <span className="jt-stat-val">{pendingCount}</span>
            </div>
          </section>

          <div className="jt-layout">
            <section className="jt-card" aria-labelledby="jt-invite-heading">
              <div className="jt-card-head">
                <h3 id="jt-invite-heading" className="jt-card-title">
                  <UserPlus size={19} aria-hidden="true" /> Undang anggota
                </h3>
              </div>
              <p className="jt-card-desc">
                Masukkan email pengurus dan pilih peran yang sesuai. Penerima akan mendapat tautan
                untuk bergabung ke klub Anda.
              </p>

              <form className="jt-form" onSubmit={handleInvite} noValidate>
                <label className="jt-field">
                  Email anggota
                  <input
                    className="jt-input"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="pelatih@klub.id"
                    disabled={submitting}
                  />
                </label>

                <label className="jt-field">
                  Peran di klub
                  <select
                    className="jt-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value as JuaraRole)}
                    disabled={submitting}
                  >
                    {TEAM_ROLES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <p className="jt-role-hint">{roleDescription(role)}</p>

                {feedback && (
                  <div
                    className={`jt-banner jt-banner-${feedback.tone}`}
                    role={feedback.tone === "error" ? "alert" : "status"}
                  >
                    {feedback.tone === "success" ? (
                      <CheckCircle2 size={17} aria-hidden="true" />
                    ) : feedback.tone === "info" ? (
                      <Clock size={17} aria-hidden="true" />
                    ) : (
                      <AlertCircle size={17} aria-hidden="true" />
                    )}
                    <span>{feedback.message}</span>
                  </div>
                )}

                <button type="submit" className="jt-btn jt-btn-primary" disabled={submitting}>
                  <UserPlus size={16} aria-hidden="true" />
                  {submitting ? "Mengirim undangan..." : "Kirim undangan"}
                </button>
              </form>
            </section>

            <section className="jt-card" aria-labelledby="jt-members-heading">
              <div className="jt-card-head">
                <h3 id="jt-members-heading" className="jt-card-title">
                  <Users size={19} aria-hidden="true" /> Daftar anggota
                </h3>
              </div>

              {members.length === 0 ? (
                <div className="jt-empty">
                  <Users size={28} aria-hidden="true" />
                  <p>Belum ada anggota lain yang terdaftar. Kirim undangan pertama lewat formulir di samping.</p>
                </div>
              ) : (
                <>
                  <div className="jt-table-wrap">
                    <table className="jt-table">
                      <thead>
                        <tr>
                          <th>Anggota</th>
                          <th>Peran</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((member) => {
                          const status = memberStatusMeta(member.status)
                          const initial = member.email.slice(0, 1).toUpperCase()
                          return (
                            <tr key={`${member.email}-${member.role}`}>
                              <td>
                                <div className="jt-member-cell">
                                  <span className="jt-avatar" aria-hidden="true">
                                    {initial}
                                  </span>
                                  <span className="jt-email">{member.email}</span>
                                </div>
                              </td>
                              <td>
                                <span className="jt-role-pill">{roleLabel(member.role)}</span>
                              </td>
                              <td>
                                <span className={`jt-status jt-status-${status.tone}`}>
                                  {status.label}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <ul className="jt-mobile-list" aria-label="Daftar anggota tim">
                    {members.map((member) => {
                      const status = memberStatusMeta(member.status)
                      const initial = member.email.slice(0, 1).toUpperCase()
                      return (
                        <li key={`${member.email}-${member.role}`} className="jt-mobile-item">
                          <div className="jt-member-cell">
                            <span className="jt-avatar" aria-hidden="true">
                              {initial}
                            </span>
                            <span className="jt-email">{member.email}</span>
                          </div>
                          <div className="jt-mobile-badges">
                            <span className="jt-role-pill">{roleLabel(member.role)}</span>
                            <span className={`jt-status jt-status-${status.tone}`}>
                              {status.label}
                            </span>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
