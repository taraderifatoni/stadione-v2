"use client"
import { safeMerchRedirect } from "@/lib/merch/login-redirect"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { safeNextPath } from "@/lib/auth-redirect"

export default function AuthCallbackPage() {
  const router = useRouter()
  const [msg, setMsg] = useState("Menyelesaikan login...")

  useEffect(() => {
    const supabase = createClient()
    let done = false

    // The ONLY success redirect. Reads and clears the boolean intent flag; the
    // destination is "/" or a path re-validated by safeMerchRedirect (internal /merch only).
    const finishLogin = () => {
      if (done) return
      done = true
      // Profil tidak lagi menghalangi: akun baru langsung ke tujuan awalnya.
      let dest = "/"
      try {
        const merch = window.sessionStorage.getItem("stadione_oauth_merch")
        const next = window.sessionStorage.getItem("stadione_oauth_next")
        const verifyNext = window.localStorage.getItem("stadione_verify_next")
        if (merch) dest = safeMerchRedirect(merch === "1" ? "/merch" : merch)
        else if (next) dest = safeNextPath(next)
        else if (verifyNext) dest = safeNextPath(verifyNext) // kembali ke halaman asal setelah klik tautan verifikasi
        window.localStorage.removeItem("stadione_verify_next")
        window.sessionStorage.removeItem("stadione_oauth_merch")
        window.sessionStorage.removeItem("stadione_oauth_next")
      } catch { /* penyimpanan tidak tersedia: beranda */ }
      router.replace(dest)
    }

    const failLogin = () => {
      if (done) return
      done = true
      try { window.sessionStorage.removeItem("stadione_oauth_merch"); window.sessionStorage.removeItem("stadione_oauth_next") } catch { /* ignore */ }
      setMsg("Login gagal. Mengarahkan ke halaman login...")
      setTimeout(() => router.replace("/login?error=oauth_failed"), 2000)
    }

    const params = new URLSearchParams(window.location.search)
    if (params.get("error") || params.get("error_description")) {
      failLogin()
      return
    }

    // Check if hash fragment has tokens (PKCE flow)
    const hasHash = window.location.hash.includes("access_token")

    // Quick check — may already be signed in
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) finishLogin()
    })

    // Also listen for state changes (PKCE processes hash → fires SIGNED_IN)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) finishLogin()
    })

    // Fallback: try getSession again after a delay
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession()
      if (data.session) finishLogin()
      else failLogin()
    }, hasHash ? 2000 : 4000)

    return () => { subscription.unsubscribe(); clearTimeout(t) }
  }, [router])

  return (
    <div style={{ minHeight: "calc(100dvh - var(--app-nav-h, 0px))", background: "#101010", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 40, height: 40, borderRadius: 20, border: "3px solid #84102D", borderTopColor: "transparent", margin: "0 auto 16px", animation: "spin 1s linear infinite" }} />
        <div style={{ fontSize: 14, color: "#C9C8CE" }}>{msg}</div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    </div>
  )
}
