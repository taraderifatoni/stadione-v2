"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ChevronLeft, GraduationCap, X } from "lucide-react"
import { C } from "@/lib/design"
import { TopBar } from "@/components/shared/TopBar"
import { GENDERS, RELATIONSHIPS, ageGroupFromBirthDate } from "@/lib/academy-enroll"

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
const selectStyle = { width: "100%", padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14 } as const
const labelStyle = { fontSize: 12, color: C.textMuted, marginBottom: 4, display: "block" } as const

export default function AcademyPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [user, setUser] = useState<any>(null)
  const [academies, setAcademies] = useState<any[]>([])
  const [selectedAcademy, setSelectedAcademy] = useState<any>(null)
  const [programs, setPrograms] = useState<any[]>([])
  const [msg, setMsg] = useState("")
  const [program, setProgram] = useState<any>(null)
  const [childName, setChildName] = useState("")
  const [day, setDay] = useState("")
  const [month, setMonth] = useState("")
  const [year, setYear] = useState("")
  const [gender, setGender] = useState("")
  const [relationship, setRelationship] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    supabase.auth.getUser().then(({ data }: any) => setUser(data.user || null))
    supabase.from("academies").select("*, venues!inner(name, status)").eq("venues.status", "active").limit(20).then(({ data: a }: any) => {
      setAcademies(a || [])
      if (a?.length) setSelectedAcademy((cur: any) => cur || a[0])
    })
  }, [supabase])

  useEffect(() => {
    if (!selectedAcademy) return
    supabase.from("programs").select("*").eq("academy_id", selectedAcademy.id).eq("is_active", true).then(({ data: p }: any) => setPrograms(p || []))
  }, [selectedAcademy, supabase])

  const thisYear = new Date().getFullYear()
  const birthDate = day && month && year ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : ""
  const dateValid = !!birthDate && !isNaN(Date.parse(birthDate)) && new Date(birthDate).getUTCDate() === Number(day)
  const group = dateValid ? ageGroupFromBirthDate(birthDate, new Date().toISOString().slice(0, 10)) : null
  const canSubmit = childName.trim().length >= 2 && dateValid && !!group && !!gender && !!relationship && !busy

  function openRegister(p: any) {
    if (!user) { router.push("/login"); return }
    setError(""); setProgram(p)
  }

  async function submit() {
    if (!program || !canSubmit) return
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/academy/enroll", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programId: program.id, childName, birthDate, gender, relationship }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setError(j.error || "Pendaftaran gagal, coba lagi"); return }
      if (j.payment_url) { window.location.href = j.payment_url; return }
      setProgram(null); setMsg(j.interest ? "Minat kamu tercatat. Tim Stadione akan mengabari begitu pendaftaran dibuka." : "Pendaftaran berhasil!")
      setTimeout(() => setMsg(""), j.interest ? 8000 : 4000)
    } catch { setError("Koneksi bermasalah, coba lagi") } finally { setBusy(false) }
  }

  return (
    <div>
      <TopBar mobileOnly title="Akademi" left={<ChevronLeft size={20} color={C.text} onClick={() => router.push("/")} style={{ cursor: "pointer" }} />} />
      <div style={{ padding: "0 16px 16px" }}>
        {msg && <div style={{ background: C.successBg, color: "#4CAF50", padding: 10, borderRadius: 10, fontSize: 13, textAlign: "center", marginBottom: 12 }}>{msg}</div>}
        <div style={{ display: "flex", gap: 4, overflowX: "auto", padding: "0 0 12px" }}>
          {academies.map((a: any) => (
            <button key={a.id} onClick={() => setSelectedAcademy(a)} style={{ padding: "8px 14px", borderRadius: 20, border: selectedAcademy?.id === a.id ? "none" : `1px solid ${C.border}`, background: selectedAcademy?.id === a.id ? C.primary : C.surface, color: selectedAcademy?.id === a.id ? "#fff" : C.textSec, fontSize: 12, whiteSpace: "nowrap", cursor: "pointer" }}>{a.venues?.name} Academy</button>
          ))}
        </div>

        {!selectedAcademy && <div style={{ textAlign: "center", padding: 40, color: C.textMuted, fontSize: 13 }}>Pilih akademi</div>}

        {selectedAcademy && (programs.length === 0
          ? <div style={{ textAlign: "center", padding: 40, color: C.textMuted, fontSize: 13 }}>Belum ada program</div>
          : programs.map((p: any) => (
            <div key={p.id} style={{ background: C.surface, borderRadius: 14, padding: 16, border: `1px solid ${C.border}`, marginBottom: 10 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: C.text }}>{p.name}</div>
              <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{p.age_group ? `Usia ${p.age_group}` : "Semua usia"}{p.duration_text ? ` · ${p.duration_text}` : selectedAcademy?.interest_only ? "" : ` · ${p.billing_cycle === "quarterly" ? "per 3 bulan" : p.billing_cycle === "semester" ? "per semester" : "per bulan"}`}</div>
              {p.description && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>{p.description}</div>}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}><GraduationCap size={13} color={C.textMuted} /><span style={{ fontSize: 12, color: C.textMuted }}>{p.max_students ? `Maks. ${p.max_students} siswa` : selectedAcademy?.interest_only ? "Kuota menyusul" : "Kuota terbuka"}</span></div>
                <span style={{ fontSize: 14, fontWeight: 600, color: C.accent }}>{p.price > 0 ? `Rp ${Number(p.price).toLocaleString("id-ID")}` : "Gratis"}</span>
              </div>
              <button onClick={() => openRegister(p)} style={{ marginTop: 12, width: "100%", padding: "11px 0", borderRadius: 10, border: "none", background: C.primary, color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{selectedAcademy?.interest_only ? "Daftar minat" : "Daftarkan anak"}</button>
            </div>
          )))}
      </div>

      {program && (
        <div style={{ position: "fixed", inset: "0 0 var(--app-nav-h, 0px) 0", background: "rgba(0,0,0,.6)", zIndex: 100, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={() => !busy && setProgram(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background: C.bg, width: "100%", maxWidth: 480, borderRadius: "18px 18px 0 0", padding: 16, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div><div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{selectedAcademy?.interest_only ? "Daftar minat" : "Daftarkan anak"}</div><div style={{ fontSize: 12, color: C.textMuted }}>{program.name}</div></div>
              <X size={20} color={C.text} style={{ cursor: "pointer" }} onClick={() => !busy && setProgram(null)} />
            </div>
            <label style={labelStyle}>Nama lengkap anak</label>
            <input value={childName} onChange={e => setChildName(e.target.value)} maxLength={80} placeholder="Sesuai akta / kartu pelajar" style={{ ...selectStyle, marginBottom: 12 }} />
            <label style={labelStyle}>Tanggal lahir</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1.4fr", gap: 8, marginBottom: 4 }}>
              <select value={day} onChange={e => setDay(e.target.value)} style={selectStyle}><option value="">Tgl</option>{Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}</select>
              <select value={month} onChange={e => setMonth(e.target.value)} style={selectStyle}><option value="">Bulan</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}</select>
              <select value={year} onChange={e => setYear(e.target.value)} style={selectStyle}><option value="">Tahun</option>{Array.from({ length: 16 }, (_, i) => thisYear - 3 - i).map(y => <option key={y} value={String(y)}>{y}</option>)}</select>
            </div>
            <div style={{ fontSize: 11, color: birthDate && !group ? C.danger : C.textMuted, marginBottom: 12, minHeight: 14 }}>{birthDate ? (group ? `Kelompok umur ${group}` : "Tanggal tidak valid atau usia di luar 3-18 tahun") : ""}</div>
            <label style={labelStyle}>Jenis kelamin</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              {GENDERS.map(g => <button key={g.value} type="button" onClick={() => setGender(g.value)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: `1px solid ${gender === g.value ? C.primary : C.border}`, background: gender === g.value ? C.primary : C.surface, color: gender === g.value ? "#fff" : C.text, fontSize: 13, cursor: "pointer" }}>{g.label}</button>)}
            </div>
            <label style={labelStyle}>Anda adalah</label>
            <select value={relationship} onChange={e => setRelationship(e.target.value)} style={{ ...selectStyle, marginBottom: 12 }}><option value="">Pilih</option>{RELATIONSHIPS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
            {error && <div style={{ color: C.danger, fontSize: 13, marginBottom: 8 }}>{error}</div>}
            <button disabled={!canSubmit} onClick={submit} style={{ width: "100%", padding: "13px 0", borderRadius: 12, border: "none", background: canSubmit ? C.primary : C.border, color: "#fff", fontSize: 15, fontWeight: 700, cursor: canSubmit ? "pointer" : "not-allowed" }}>
              {busy ? "Memproses..." : selectedAcademy?.interest_only ? "Kirim minat" : program.price > 0 ? `Lanjut bayar Rp ${Number(program.price).toLocaleString("id-ID")}` : "Daftar gratis"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
