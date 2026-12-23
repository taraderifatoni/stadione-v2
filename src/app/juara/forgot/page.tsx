"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

export default function JuaraForgotPage() {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const redirectTo = `${window.location.origin}/juara/auth/callback?next=${encodeURIComponent("/juara/reset")}`
    const { error: err } = await createClient().auth.resetPasswordForEmail(email, { redirectTo })
    setLoading(false)
    if (err) { setError("Belum bisa mengirim tautan. Coba lagi sebentar lagi."); return }
    setSent(true)
  }

  return (
    <div className="ju-auth">
      <section className="ju-auth-side" style={{ gridColumn: "1 / -1" }}>
        <div className="ju-auth-card">
          {sent ? (
            <>
              <h2>Cek email Anda</h2>
              <p>Jika email itu terdaftar, tautan untuk membuat kata sandi baru sudah kami kirim. Buka tautan dari perangkat yang sama.</p>
              <Link className="ju-btn ju-btn-wide" style={{ marginTop: 20 }} href="/juara/login">Kembali ke Masuk</Link>
            </>
          ) : (
            <>
              <h2>Lupa kata sandi</h2>
              <p>Masukkan email akun Anda, kami kirim tautan untuk membuat kata sandi baru.</p>
              <form className="ju-form" onSubmit={submit}>
                <label className="ju-label">
                  Email
                  <input className="ju-input" type="email" autoComplete="email" required
                    value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@klub.id" />
                </label>
                {error && <div className="ju-error" role="alert">{error}</div>}
                <button className="ju-btn ju-btn-primary ju-btn-wide" type="submit" disabled={loading}>
                  {loading ? "Mengirim..." : "Kirim tautan"} <ArrowRight size={16} aria-hidden="true" />
                </button>
              </form>
              <div className="ju-auth-switch"><Link className="ju-link" href="/juara/login">Kembali ke Masuk</Link></div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
