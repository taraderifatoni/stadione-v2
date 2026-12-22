"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { ProfileForm } from "@/components/profile/ProfileForm"
import { PROVINCES } from "@/lib/indonesia-regions"
import { readProfile, toMetadata, validateProfile, type ProfileData } from "@/lib/profile"

const EMPTY: ProfileData = { fullName: "", birthDate: "", gender: "", provinceCode: "", city: "" }

export default function OnboardingPage() {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [value, setValue] = useState<ProfileData>(EMPTY)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { router.replace("/login"); return }
      setValue(readProfile(data.user))
      setReady(true)
    })
  }, [supabase, router])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const err = validateProfile(value)
    if (err) { setError(err); return }
    setSaving(true); setError("")
    const province = PROVINCES.find((p) => p.code === value.provinceCode)?.name || ""
    const { error: upErr } = await supabase.auth.updateUser({ data: toMetadata(value, province) })
    setSaving(false)
    if (upErr) { setError("Gagal menyimpan. Coba lagi."); return }
    router.replace("/")
    router.refresh()
  }

  async function skip() {
    await supabase.auth.updateUser({ data: { onboarding_skipped: true } })
    router.replace("/")
    router.refresh()
  }

  if (!ready) return <div style={{ padding: 40, textAlign: "center", color: C.textMuted }}>Memuat...</div>

  return (
    <div style={{ padding: "32px 24px 40px", maxWidth: 480, margin: "0 auto" }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>Lengkapi profil</div>
      <div style={{ fontSize: 13, color: C.textMuted, margin: "4px 0 24px" }}>Satu langkah singkat sebelum mulai booking.</div>
      <form onSubmit={save}>
        <ProfileForm value={value} onChange={setValue} />
        {error && <div role="alert" style={{ fontSize: 13, color: C.primaryLight, margin: "14px 0 0" }}>{error}</div>}
        <button type="submit" disabled={saving} style={{ width: "100%", minHeight: 48, marginTop: 20, borderRadius: 10, border: "none", background: C.primary, color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer" }}>{saving ? "Menyimpan..." : "Simpan dan lanjut"}</button>
        <button type="button" onClick={skip} style={{ width: "100%", minHeight: 44, marginTop: 8, background: "none", border: "none", color: C.textMuted, fontSize: 14, cursor: "pointer" }}>Lewati dulu</button>
      </form>
    </div>
  )
}
