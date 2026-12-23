"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useJuaraSession } from "@/components/juara/SessionProvider"

export default function JuaraResetPage() {
  const router = useRouter()
  const { user, loading: sessionLoading } = useJuaraSession()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error: err } = await createClient().auth.updateUser({ password })
    setLoading(false)
    if (err) { setError("Kata sandi belum bisa diganti. Minta tautan baru lalu coba lagi."); return }
    router.replace("/juara")
    router.refresh()
  }

  return (
    <div className="ju-auth">
      <section className="ju-auth-side" style={{ gridColumn: "1 / -1" }}>
        <div className="ju-auth-card">
          {!sessionLoading && !user ? (
            <>
              <h2>Tautan sudah tidak berlaku</h2>
              <p>Minta tautan baru untuk membuat kata sandi.</p>
              <Link className="ju-btn ju-btn-primary ju-btn-wide" style={{ marginTop: 20 }} href="/juara/forgot">Minta tautan baru</Link>
            </>
          ) : (
            <>
              <h2>Buat kata sandi baru</h2>
              <p>Pilih kata sandi yang mudah Anda ingat, minimal 8 karakter.</p>
              <form className="ju-form" onSubmit={submit}>
                <label className="ju-label">
                  Kata sandi baru
                  <input className="ju-input" type="password" autoComplete="new-password" required minLength={8}
                    value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                {error && <div className="ju-error" role="alert">{error}</div>}
                <button className="ju-btn ju-btn-primary ju-btn-wide" type="submit" disabled={loading || sessionLoading}>
                  {loading ? "Menyimpan..." : "Simpan dan masuk"} <ArrowRight size={16} aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
