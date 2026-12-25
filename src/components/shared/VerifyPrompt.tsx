"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { isVerified } from "@/lib/auth/verification"

export const VERIFY_NEXT_KEY = "stadione_verify_next"

/**
 * Pemberitahuan "email belum diverifikasi" dengan tombol kirim ulang tautan dan "Sudah verifikasi".
 * Tampil hanya untuk akun yang sudah masuk dan belum terverifikasi. Saat diklik tautan di email,
 * pengguna kembali ke halaman ini (tujuan dicatat di localStorage dan dibaca /auth/callback).
 * `variant="banner"` untuk pita di atas halaman, `variant="inline"` untuk di dalam alur (mis. kode promo).
 * `onVerified` dipanggil setelah pengguna menekan "Sudah verifikasi" dan akunnya memang sudah terverifikasi.
 */
export default function VerifyPrompt({ variant = "banner", force = false, onVerified }: { variant?: "banner" | "inline"; force?: boolean; onVerified?: () => void }) {
  const [state, setState] = useState<"hidden" | "needed">(force ? "needed" : "hidden")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      if (data.user && !isVerified(data.user)) setState("needed")
      else if (!force) setState("hidden")
    })
  }, [force])

  async function resend() {
    setBusy(true); setNote("")
    try { window.localStorage.setItem(VERIFY_NEXT_KEY, window.location.pathname + window.location.search) } catch { /* abaikan */ }
    const r = await fetch("/api/auth/verification", { method: "POST" })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok && d.verified) { setState("hidden"); onVerified?.(); return }
    setNote(r.ok ? "Tautan dikirim. Cek kotak masuk dan folder spam, lalu klik tautannya." : d.error || "Tautan belum bisa dikirim.")
  }

  async function check() {
    setBusy(true); setNote("")
    const supabase = createClient()
    await supabase.auth.refreshSession()
    const { data } = await supabase.auth.getUser()
    setBusy(false)
    if (isVerified(data.user)) { setState("hidden"); onVerified?.() }
    else setNote("Belum terverifikasi. Klik tautan di email kamu dulu.")
  }

  if (state === "hidden") return null
  const inline = variant === "inline"
  return (
    <div role="status" style={{
      background: inline ? "#FFF4E5" : "#FFF4E5", color: "#5A3A00", borderBottom: inline ? undefined : "1px solid #F2D9AE",
      border: inline ? "1px solid #F2D9AE" : undefined, borderRadius: inline ? 12 : 0,
      padding: "10px 16px", fontSize: 13, lineHeight: 1.45, margin: inline ? "10px 0" : 0,
    }}>
      <strong>Email kamu belum diverifikasi.</strong>{" "}
      Kamu tetap bisa memakai Stadione. Verifikasi dibutuhkan untuk memakai promo, menukar poin, dan menarik saldo.
      <span style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button type="button" disabled={busy} onClick={resend} style={{ minHeight: 36, padding: "0 14px", borderRadius: 999, border: "1px solid #5A3A00", background: "#5A3A00", color: "#fff", fontWeight: 700 }}>Kirim ulang tautan</button>
        <button type="button" disabled={busy} onClick={check} style={{ minHeight: 36, padding: "0 14px", borderRadius: 999, border: "1px solid #5A3A00", background: "transparent", color: "#5A3A00", fontWeight: 700 }}>Sudah verifikasi</button>
      </span>
      {note && <span role="alert" style={{ display: "block", marginTop: 6 }}>{note}</span>}
    </div>
  )
}
