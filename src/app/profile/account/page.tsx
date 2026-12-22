"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { TopBar } from "@/components/shared/TopBar"
import { ProfileForm } from "@/components/profile/ProfileForm"
import { createClient } from "@/lib/supabase/client"
import { C } from "@/lib/design"
import { PROVINCES } from "@/lib/indonesia-regions"
import { fetchProfile, hasPassword, saveProfile as persistProfile, toFormData, validateProfile, type ProfileData } from "@/lib/profile"
import type { User } from "@supabase/supabase-js"

const input = { width: "100%", padding: 12, minHeight: 44, background: C.elevated, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 15, boxSizing: "border-box" } as const
const btn = { width: "100%", minHeight: 48, borderRadius: 10, border: "none", background: C.text, color: C.bg, fontSize: 15, fontWeight: 700, cursor: "pointer" } as const
const card = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginBottom: 16 } as const

export default function AccountPage() {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [pMsg, setPMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState("")
  const [pw2, setPw2] = useState("")
  const [wMsg, setWMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [wSaving, setWSaving] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { router.replace("/login?redirect=/profile"); return }
      setUser(data.user)
      fetchProfile(supabase, data.user.id).then(({ row }) => setProfile(toFormData(data.user, row)))
    })
  }, [supabase, router])

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!profile) return
    const err = validateProfile(profile)
    if (err) { setPMsg({ ok: false, text: err }); return }
    setSaving(true); setPMsg(null)
    const province = PROVINCES.find((p) => p.code === profile.provinceCode)?.name || ""
    const ok = await persistProfile(supabase, user!.id, profile, province)
    setSaving(false)
    setPMsg(!ok ? { ok: false, text: "Gagal menyimpan. Coba lagi." } : { ok: true, text: "Profil tersimpan." })
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault()
    if (pw.length < 8) { setWMsg({ ok: false, text: "Kata sandi minimal 8 karakter." }); return }
    if (pw !== pw2) { setWMsg({ ok: false, text: "Konfirmasi kata sandi tidak sama." }); return }
    setWSaving(true); setWMsg(null)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setWSaving(false)
    if (error) {
      setWMsg({ ok: false, text: /reauth|recent|same/i.test(error.message) ? "Masuk ulang dulu, lalu coba lagi (kata sandi baru harus berbeda)." : "Gagal mengubah kata sandi." })
      return
    }
    setPw(""); setPw2("")
    setWMsg({ ok: true, text: "Kata sandi tersimpan." })
    supabase.auth.getUser().then(({ data }) => data.user && setUser(data.user))
  }

  const withPw = hasPassword(user)

  return (
    <div>
      <TopBar title="Pengaturan Akun" left={<ChevronLeft size={20} color={C.text} onClick={() => router.back()} style={{ cursor: "pointer" }} />} />
      {!user || !profile ? (
        <div style={{ padding: 40, textAlign: "center", color: C.textMuted }}>Memuat...</div>
      ) : (
        <div style={{ padding: "0 16px 32px", maxWidth: 520, margin: "0 auto" }}>
          <form onSubmit={saveProfile} style={card}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 14 }}>Data diri</div>
            <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 14 }}>Email: {user.email}</div>
            <ProfileForm value={profile} onChange={setProfile} />
            {pMsg && <div role="status" style={{ fontSize: 13, margin: "14px 0 0", color: pMsg.ok ? "#4ADE80" : C.primaryLight }}>{pMsg.text}</div>}
            <button className="sd-field" type="submit" disabled={saving} style={{ ...btn, marginTop: 16 }}>{saving ? "Menyimpan..." : "Simpan perubahan"}</button>
          </form>

          <form onSubmit={savePassword} style={card}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{withPw ? "Ubah kata sandi" : "Buat kata sandi"}</div>
            {!withPw && <div style={{ fontSize: 12, color: C.textMuted, margin: "4px 0 0" }}>Akun ini masuk lewat Google. Buat kata sandi agar bisa masuk dengan email juga.</div>}
            <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
              <input type="password" autoComplete="new-password" aria-label="Kata sandi baru" placeholder="Kata sandi baru (min. 8 karakter)" value={pw} onChange={(e) => setPw(e.target.value)} className="sd-field" style={input} />
              <input type="password" autoComplete="new-password" aria-label="Ulangi kata sandi baru" placeholder="Ulangi kata sandi baru" value={pw2} onChange={(e) => setPw2(e.target.value)} className="sd-field" style={input} />
            </div>
            {wMsg && <div role="status" style={{ fontSize: 13, margin: "12px 0 0", color: wMsg.ok ? "#4ADE80" : C.primaryLight }}>{wMsg.text}</div>}
            <button className="sd-field" type="submit" disabled={wSaving} style={{ ...btn, marginTop: 14 }}>{wSaving ? "Menyimpan..." : withPw ? "Ubah kata sandi" : "Simpan kata sandi"}</button>
          </form>
        </div>
      )}
    </div>
  )
}
