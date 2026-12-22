"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { fetchProfile, needsOnboarding } from "@/lib/profile"

export default function AuthCallbackPage() {
  const router = useRouter()
  const [msg, setMsg] = useState("Menyelesaikan login...")

  useEffect(() => {
    const supabase = createClient()
    let done = false

    // The ONLY success redirect. Reads and clears the boolean intent flag; the
    // destination is always one of two fixed literals, never a user-supplied path.
    const finishLogin = () => {
      if (done) return
      done = true
      let wantsMerch = false
      try {
        wantsMerch = window.sessionStorage.getItem("stadione_oauth_merch") === "1"
        window.sessionStorage.removeItem("stadione_oauth_merch")
      } catch { /* storage unavailable → default home */ }
      supabase.auth.getUser().then(async ({ data }) => {
        const res = data.user ? await fetchProfile(supabase, data.user.id) : { row: null, error: true }
        router.replace(needsOnboarding(res) ? "/onboarding" : wantsMerch ? "/merch" : "/")
      })
    }

    const failLogin = () => {
      if (done) return
      done = true
      try { window.sessionStorage.removeItem("stadione_oauth_merch") } catch { /* ignore */ }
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
    <div style={{ minHeight: "100vh", background: "#101010", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 40, height: 40, borderRadius: 20, border: "3px solid #84102D", borderTopColor: "transparent", margin: "0 auto 16px", animation: "spin 1s linear infinite" }} />
        <div style={{ fontSize: 14, color: "#C9C8CE" }}>{msg}</div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    </div>
  )
}
