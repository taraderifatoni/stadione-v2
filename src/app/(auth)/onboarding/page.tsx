"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { AUTH_LIGHT as C } from "@/lib/design"
import { ProfileForm } from "@/components/profile/ProfileForm"
import { PROVINCES } from "@/lib/indonesia-regions"
import { EMPTY_PROFILE, fetchProfile, saveProfile, skipOnboarding, toFormData, validateProfile, type ProfileData } from "@/lib/profile"

export default function OnboardingPage() {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [value, setValue] = useState<ProfileData>(EMPTY_PROFILE)
  const [ready, setReady] = useState(false)
  const [userId, setUserId] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { router.replace("/login"); return }
      setUserId(data.user.id)
      fetchProfile(supabase, data.user.id).then(({ row }) => {
        setValue(toFormData(data.user, row))
        setReady(true)
      })
    })
  }, [supabase, router])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const err = validateProfile(value)
    if (err) { setError(err); return }
    setSaving(true); setError("")
    const province = PROVINCES.find((p) => p.code === value.provinceCode)?.name || ""
    const ok = await saveProfile(supabase, userId, value, province)
    setSaving(false)
    if (!ok) { setError("Gagal menyimpan. Coba lagi."); return }
    router.replace("/profile")
    router.refresh()
  }

  async function skip() {
    await skipOnboarding(supabase, userId)
    router.replace("/")
    router.refresh()
  }

  if (!ready) return <div style={{ padding: 40, textAlign: "center", color: C.textMuted }}>Memuat...</div>

  return (
    <div style={{ padding: "32px 24px 40px", maxWidth: 480, margin: "0 auto" }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>Data saya</div>
      <div style={{ fontSize: 13, color: C.textMuted, margin: "4px 0 24px" }}>Opsional. Kamu bisa booking dan belanja tanpa mengisi ini, dan mengubahnya kapan saja.</div>
      <form onSubmit={save}>
        <ProfileForm value={value} onChange={setValue} />
        {error && <div role="alert" style={{ fontSize: 13, color: C.primaryLight, margin: "14px 0 0" }}>{error}</div>}
        <button className="sd-field" type="submit" disabled={saving} style={{ width: "100%", minHeight: 48, marginTop: 20, borderRadius: 10, border: "none", background: C.text, color: C.bg, fontSize: 15, fontWeight: 700, cursor: "pointer" }}>{saving ? "Menyimpan..." : "Simpan"}</button>
        <button className="sd-field" type="button" onClick={skip} style={{ width: "100%", minHeight: 44, marginTop: 8, background: "none", border: "none", color: C.textMuted, fontSize: 14, cursor: "pointer" }}>Nanti saja</button>
      </form>
    </div>
  )
}
