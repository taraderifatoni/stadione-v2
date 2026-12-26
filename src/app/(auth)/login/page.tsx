"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Check } from "lucide-react"
import { useAuth } from "@/hooks/useAuth"
import { createClient } from "@/lib/supabase/client"
import { safeNextPath } from "@/lib/auth-redirect"
import { safeMerchRedirect } from "@/lib/merch/login-redirect"

const MERCH_FLAG = "stadione_oauth_merch"
const NEXT_FLAG = "stadione_oauth_next"
const isMerchPath = (v: string) => v === "/merch" || v.startsWith("/merch/") || v.startsWith("/merch?")

const BENEFITS = ["Booking dan riwayat tersimpan", "Desain jersey tersimpan", "Pesanan merch bisa dilacak"]

const field = { width: "100%", minHeight: 48, padding: "10px 14px", background: "#fff", border: "1px solid #C9C8CE", borderRadius: 10, color: "#101010", fontSize: 16, boxSizing: "border-box" } as const

function LoginForm() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showEmail, setShowEmail] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const { signIn } = useAuth()
  const supabase = createClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const wanted = searchParams.get("redirect")
  const hasPick = !!wanted && wanted !== "/"

  function clearFlags() {
    try { window.sessionStorage.removeItem(MERCH_FLAG); window.sessionStorage.removeItem(NEXT_FLAG) } catch { /* abaikan */ }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)
    clearFlags()
    const { error: err } = await signIn(email, password)
    if (err) {
      setError("Email atau kata sandi salah")
      setLoading(false)
      return
    }
    router.push(safeNextPath(wanted))
    router.refresh()
  }

  async function handleGoogleLogin() {
    setLoading(true)
    setError("")
    try {
      // Hanya jalur internal yang sudah divalidasi yang disimpan; callback memeriksanya lagi.
      clearFlags()
      if (wanted && isMerchPath(wanted)) window.sessionStorage.setItem(MERCH_FLAG, safeMerchRedirect(wanted))
      else if (wanted) window.sessionStorage.setItem(NEXT_FLAG, safeNextPath(wanted))
    } catch { /* penyimpanan tidak tersedia */ }
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (err) {
      clearFlags()
      setError("Gagal masuk dengan Google. Coba lagi.")
      setLoading(false)
    }
  }

  return (
    <div>
      <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontStyle: "italic", fontWeight: 800, textTransform: "uppercase", fontSize: 38, lineHeight: 1, color: "#101010" }}>Masuk untuk lanjut</h1>
      <p style={{ margin: "10px 0 24px", fontSize: 15, color: "#3A3A3E" }}>
        {hasPick ? "Isian dan pilihan kamu tetap tersimpan, kamu kembali ke halaman tadi." : "Satu ketukan, langsung pakai."}
      </p>

      <button type="button" onClick={handleGoogleLogin} disabled={loading} style={{ width: "100%", minHeight: 52, borderRadius: 10, border: "1px solid #C9C8CE", background: "#fff", color: "#101010", fontSize: 16, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, opacity: loading ? 0.6 : 1 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
        Lanjut dengan Google
      </button>

      {!showEmail ? (
        <button type="button" onClick={() => setShowEmail(true)} style={{ width: "100%", minHeight: 52, marginTop: 12, borderRadius: 10, border: "1px solid #101010", background: "transparent", color: "#101010", fontSize: 16, fontWeight: 700, cursor: "pointer" }}>
          Pakai email
        </button>
      ) : (
        <form onSubmit={handleSubmit} style={{ marginTop: 18, display: "grid", gap: 12 }}>
          <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700, color: "#3A3A3E" }}>
            Email
            <input type="email" name="email" autoComplete="email" placeholder="nama@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required style={field} />
          </label>
          <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700, color: "#3A3A3E" }}>
            Kata sandi
            <input type="password" name="password" autoComplete="current-password" placeholder="Kata sandi" value={password} onChange={(e) => setPassword(e.target.value)} required style={field} />
          </label>
          <div style={{ textAlign: "right" }}>
            <Link href="/forgot-password" style={{ fontSize: 14, color: "#84102D", fontWeight: 700 }}>Lupa kata sandi?</Link>
          </div>
          <button type="submit" disabled={loading} style={{ minHeight: 52, borderRadius: 10, border: "none", background: "#84102D", color: "#fff", fontSize: 16, fontWeight: 700, cursor: "pointer", opacity: loading ? 0.7 : 1 }}>{loading ? "Masuk..." : "Masuk"}</button>
          <div style={{ textAlign: "center", fontSize: 14, color: "#3A3A3E" }}>
            Belum punya akun? <Link href={hasPick ? `/register?redirect=${encodeURIComponent(safeNextPath(wanted))}` : "/register"} style={{ color: "#84102D", fontWeight: 700 }}>Daftar dengan email</Link>
          </div>
        </form>
      )}
      {error && <div role="alert" style={{ marginTop: 14, fontSize: 14, color: "#B00020", fontWeight: 700 }}>{error}</div>}

      <div style={{ marginTop: 28, background: "#fff", border: "1px solid #E3E2E6", borderRadius: 14, padding: "18px 20px" }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 10, color: "#101010" }}>Dengan akun Stadione kamu dapat</div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {BENEFITS.map((b) => (
            <li key={b} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, color: "#3A3A3E" }}>
              <Check size={18} color="#0E5A37" aria-hidden="true" /> {b}
            </li>
          ))}
        </ul>
      </div>
      <p style={{ textAlign: "center", fontSize: 13, color: "#5F5E66", marginTop: 16 }}>Tidak ada formulir. Data lain hanya diminta saat dibutuhkan.</p>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
