"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ChevronLeft, GraduationCap, MapPin, X } from "lucide-react"
import { C } from "@/lib/design"
import { TopBar } from "@/components/shared/TopBar"
import { ADULT_AGE, FILLERS, GENDERS, RELATIONSHIPS, ageGroupFromBirthDate, ageOn, birthYears, startLabel, parseAgeRange } from "@/lib/academy-enroll"
import { termsFor } from "@/lib/academy-terms"
import { loginUrl } from "@/lib/auth-redirect"
import { clearDraft, loadDraft, saveDraft } from "@/lib/auth-return"

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
const DRAFT_KEY = "academy-interest"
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
  const [filler, setFiller] = useState("")
  const [guardianName, setGuardianName] = useState("")
  const [contact, setContact] = useState("")
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [seats, setSeats] = useState<Record<string, { remaining: number | null; full: boolean }>>({})
  const [error, setError] = useState("")

  // Kembali dari pembayaran: tanyakan status ke server (yang bertanya ke DOKU bila belum ada kabar), lalu tampilkan hasilnya.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("bayar")
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return
    let stop = false
    setMsg("Memeriksa pembayaranmu…")
    ;(async () => {
      for (let i = 0; i < 8 && !stop; i++) {
        const r = await fetch(`/api/payment/status?enrollmentId=${id}`).catch(() => null)
        const j = r && r.ok ? await r.json().catch(() => null) : null
        if (j?.enrollmentStatus === "active") { setMsg("Pembayaran diterima. Kamu terdaftar di program ini. Lokasi dan jadwal latihan dikabari lewat WhatsApp."); return }
        if (j?.enrollmentStatus === "dropped" && j?.paymentStatus === "paid") { setMsg("Pembayaranmu masuk setelah batas waktu dan kuota sudah penuh. Uangmu dikembalikan penuh oleh admin."); return }
        if (j?.paymentStatus === "failed" || j?.paymentStatus === "expired") { setMsg("Pembayaran belum berhasil atau sudah kedaluwarsa. Kamu bisa mendaftar lagi."); return }
        await new Promise((res) => setTimeout(res, 3000))
      }
      if (!stop) setMsg("Pembayaranmu masih menunggu konfirmasi. Halaman ini bisa dibuka lagi nanti; kalau sudah membayar, pendaftaran aktif otomatis.")
    })()
    return () => { stop = true }
  }, [])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }: any) => setUser(data.user || null))
    supabase.from("academies").select("*, venues!inner(name, slug, city, photos, status)").eq("venues.status", "active").limit(20).then(({ data: a }: any) => {
      setAcademies(a || [])
      if (a?.length) setSelectedAcademy((cur: any) => cur || a[0])
    })
  }, [supabase])

  useEffect(() => {
    if (!selectedAcademy) return
    supabase.from("programs").select("*").eq("academy_id", selectedAcademy.id).eq("is_active", true).then(({ data: p }: any) => {
      setPrograms(p || [])
      if (!selectedAcademy.interest_only) (p || []).filter((x: any) => x.max_students && !x.price_on_request).forEach((x: any) => {
        fetch(`/api/academy/seats?programId=${x.id}`).then((r) => r.ok ? r.json() : null).then((j) => { if (j) setSeats((m) => ({ ...m, [x.id]: { remaining: j.remaining, full: !!j.full } })) }).catch(() => {})
      })
      // Isian yang dibuat sebelum masuk/daftar dikembalikan (hanya di peramban; dihapus setelah terkirim).
      const d = loadDraft<any>(DRAFT_KEY)
      const prog = d && (p || []).find((x: any) => x.id === d.programId)
      if (prog) {
        setChildName(d.childName || ""); setDay(d.day || ""); setMonth(d.month || ""); setYear(d.year || "")
        setGender(d.gender || ""); setRelationship(d.relationship || ""); setFiller(d.filler || "")
        setGuardianName(d.guardianName || ""); setContact(d.contact || "")
        setProgram(prog)
      }
    })
  }, [selectedAcademy, supabase])

  const photos: string[] = (() => {
    const raw = selectedAcademy?.venues?.photos
    let v: unknown = raw
    if (typeof raw === "string") { try { v = JSON.parse(raw) } catch { v = [] } }
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.startsWith("/")) : []
  })()
  const first = programs[0]
  const single = programs.length === 1
  // Satu program: info ringkas tampil sekali sebagai chip, kartu program tidak mengulanginya.
  const facts: string[] = single ? [
    first.age_group ? `Usia ${first.age_group}` : "",
    startLabel(first.start_date),
    first.duration_text || "",
    first.max_students ? `Kuota ${first.max_students} orang` : "",
  ].filter(Boolean) : []
  // Foto utama: foto latihan yang terang bila ada, selain itu foto pertama.
  const heroSrc = photos.find((x) => x.includes("latihan")) || photos[0]
  const restPhotos = photos.filter((x) => x !== heroSrc).slice(0, 3)

  const thisYear = new Date().getFullYear()
  const today = new Date().toISOString().slice(0, 10)
  const range = parseAgeRange(program?.age_group)
  const years = birthYears(range, thisYear)
  const interestOnly = !!selectedAcademy?.interest_only
  const birthDate = day && month && year ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : ""
  const dateValid = !!birthDate && !isNaN(Date.parse(birthDate)) && new Date(birthDate).getUTCDate() === Number(day)
  const group = dateValid ? ageGroupFromBirthDate(birthDate, today, range) : null
  const age = dateValid ? ageOn(birthDate, today) : null
  const isPlayer = filler === "pemain"
  const minorPlayer = isPlayer && age !== null && age < ADULT_AGE
  const rangeText = range.max === null ? `usia ${range.min} tahun ke atas` : `usia ${range.min}-${range.max} tahun`
  const waOk = /^(\+?62|0)8[\d\s.-]{7,14}$/.test(contact.trim())
  const nameLabel = isPlayer ? "Nama lengkap" : "Nama lengkap pemain"
  const onRequest = !!program?.price_on_request          // biaya ditentukan admin: tanya lewat chat, tanpa bayar online
  const noPay = interestOnly || onRequest
  const terms = noPay ? null : termsFor(program?.terms_version)
  const paid = !noPay && Number(program?.price) > 0
  const paidMinorBlocked = paid && minorPlayer
  const canSubmit = !!filler && childName.trim().length >= 2 && dateValid && !!group && !!gender && !busy
    && (isPlayer || !!relationship)
    && waOk && !paidMinorBlocked && (!terms || accepted)
    && (!minorPlayer || guardianName.trim().length >= 2)

  function openRegister(p: any) {
    // Formulir bisa diisi tanpa masuk; masuk baru diminta saat mengirim.
    setError(""); setAccepted(false); setProgram(p)
  }

  async function submit() {
    if (!program || !canSubmit) return
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) {
      // Simpan isian di peramban, lalu kembali ke halaman ini sesudah masuk atau daftar.
      saveDraft(DRAFT_KEY, { programId: program.id, childName, day, month, year, gender, relationship, filler, guardianName, contact })
      router.push(loginUrl("/academy")); return
    }
    setBusy(true); setError("")
    try {
      const res = await fetch(onRequest ? "/api/academy/inquiry" : "/api/academy/enroll", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programId: program.id, childName, birthDate, gender, filler, relationship: isPlayer ? "pemain" : relationship, contactWhatsapp: contact || undefined, acceptTerms: terms ? accepted : undefined, guardianName: minorPlayer ? guardianName : undefined }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setError(j.error || "Pendaftaran gagal, coba lagi"); return }
      clearDraft(DRAFT_KEY)
      if (j.conversationId) { router.push(`/bantuan/${j.conversationId}`); return }
      if (j.payment_url) { window.location.href = j.payment_url; return }
      setProgram(null); setMsg(j.interest ? "Minat kamu tercatat. Tim Stadione akan mengabari begitu pendaftaran dibuka." : "Pendaftaran berhasil!")
      setTimeout(() => setMsg(""), j.interest ? 8000 : 4000)
    } catch { setError("Koneksi bermasalah, coba lagi") } finally { setBusy(false) }
  }

  return (
    <div className="pub">
      <TopBar mobileOnly title="Akademi" left={<ChevronLeft size={20} color={C.text} onClick={() => router.push("/")} style={{ cursor: "pointer" }} />} />
      <div className="pub-page">
        <div className="pub-page-head hidden md:block">
          <h1 className="pub-page-title">Akademi</h1>
          <p className="pub-page-sub">Program latihan untuk pemain muda dari akademi mitra Stadione.</p>
        </div>
        {msg && <div style={{ background: C.successBg, color: "#4CAF50", padding: 10, borderRadius: 10, fontSize: 13, textAlign: "center", marginBottom: 12 }}>{msg}</div>}
        {academies.length > 1 && <div style={{ display: "flex", gap: 4, overflowX: "auto", padding: "0 0 12px" }}>
          {academies.map((a: any) => (
            <button key={a.id} onClick={() => setSelectedAcademy(a)} style={{ padding: "8px 14px", borderRadius: 20, border: selectedAcademy?.id === a.id ? "none" : `1px solid ${C.border}`, background: selectedAcademy?.id === a.id ? C.primary : C.surface, color: selectedAcademy?.id === a.id ? "#fff" : C.textSec, fontSize: 12, whiteSpace: "nowrap", cursor: "pointer" }}>{a.venues?.name} Academy</button>
          ))}
        </div>}

        {!selectedAcademy && <div style={{ textAlign: "center", padding: 40, color: C.textMuted, fontSize: 13 }}>Pilih akademi</div>}

        {selectedAcademy && (
          <div className="pub-ac">
            {heroSrc && (
              <div className="pub-vd-hero pub-ac-hero">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={heroSrc} alt={`${selectedAcademy.venues?.name || "Akademi"} - pemain berlatih`} width={768} height={427} />
              </div>
            )}
            <div className="pub-ac-intro">
              <h2 className="pub-ac-name">{selectedAcademy.venues?.name}</h2>
              {selectedAcademy.venues?.city && <p className="pub-ac-city"><MapPin size={14} aria-hidden="true" />{selectedAcademy.venues.city}</p>}
              {facts.length > 0 && <ul className="pub-ac-facts" aria-label="Info program">{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
            </div>
            <div className="pub-ac-side">
              {programs.length === 0
                ? <div style={{ textAlign: "center", padding: 40, color: C.textMuted, fontSize: 13 }}>Belum ada program</div>
                : programs.map((p: any) => (
            <div key={p.id} style={{ background: C.surface, borderRadius: 14, padding: 16, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{p.name}</div>
              {!single && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{p.age_group ? `Usia ${p.age_group}` : "Semua usia"}{startLabel(p.start_date) ? ` · ${startLabel(p.start_date)}` : ""}{p.duration_text ? ` · ${p.duration_text}` : selectedAcademy?.interest_only ? "" : ` · ${p.billing_cycle === "quarterly" ? "per 3 bulan" : p.billing_cycle === "semester" ? "per semester" : "per bulan"}`}</div>}
              {p.description && <div style={{ fontSize: 13, color: C.textMuted, marginTop: 6, lineHeight: 1.5 }}>{p.description}</div>}
              {p.location_text && <div style={{ fontSize: 13, color: C.textMuted, marginTop: 6, lineHeight: 1.5 }}>{p.location_text}</div>}
              <div style={{ display: "flex", justifyContent: single ? "flex-end" : "space-between", alignItems: "center", marginTop: 10 }}>
                {!single && <div style={{ display: "flex", alignItems: "center", gap: 4 }}><GraduationCap size={13} color={C.textMuted} /><span style={{ fontSize: 12, color: C.textMuted }}>{p.max_students ? (seats[p.id] ? (seats[p.id].full ? "Kuota penuh" : `Sisa ${seats[p.id].remaining} dari ${p.max_students} tempat`) : `Kuota ${p.max_students} orang`) : selectedAcademy?.interest_only ? "Kuota menyusul" : "Kuota terbuka"}</span></div>}
                <span style={{ fontSize: 14, fontWeight: 600, color: C.accent }}>{p.price_on_request ? "Biaya: tanya admin" : p.price > 0 ? `Rp ${Number(p.price).toLocaleString("id-ID")}` : "Gratis"}</span>
              </div>
              {single && seats[p.id] && <div style={{ fontSize: 12, color: seats[p.id].full ? C.danger : C.textMuted, marginTop: 6 }}>{seats[p.id].full ? "Kuota penuh" : `Sisa ${seats[p.id].remaining} dari ${p.max_students} tempat`}</div>}
              <button disabled={!!seats[p.id]?.full} onClick={() => openRegister(p)} style={{ marginTop: 12, width: "100%", padding: "12px 0", borderRadius: 10, border: "none", background: C.primary, color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{seats[p.id]?.full ? "Kuota penuh" : p.price_on_request ? "Chat admin untuk biaya" : selectedAcademy?.interest_only ? "Daftar minat" : "Daftar program"}</button>
            </div>
                ))}
              {selectedAcademy.venues?.slug && (
                <Link className="pub-btn pub-ac-link" href={`/venue/${encodeURIComponent(selectedAcademy.venues.slug)}`}>Lihat halaman {selectedAcademy.venues?.name}</Link>
              )}
            </div>
            {selectedAcademy.description && <p className="pub-ac-about">{selectedAcademy.description}</p>}
            {restPhotos.length > 0 && (
              <div className="pub-ac-gallery" aria-label="Galeri foto" style={{ gridTemplateColumns: `repeat(${restPhotos.length}, minmax(0, 1fr))` }}>
                {restPhotos.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt={`${selectedAcademy.venues?.name} - suasana latihan`} loading="lazy" />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {program && (
        <div style={{ position: "fixed", inset: "0 0 var(--app-nav-h, 0px) 0", background: "rgba(0,0,0,.6)", zIndex: 100, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={() => !busy && setProgram(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background: C.bg, width: "100%", maxWidth: 480, borderRadius: "18px 18px 0 0", padding: 16, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div><div style={{ fontSize: 16, fontWeight: 700, color: C.text }}>{onRequest ? "Chat admin untuk biaya" : selectedAcademy?.interest_only ? "Daftar minat" : "Daftar program"}</div><div style={{ fontSize: 12, color: C.textMuted }}>{program.name}</div></div>
              <X size={20} color={C.text} style={{ cursor: "pointer" }} onClick={() => !busy && setProgram(null)} />
            </div>
            <label style={labelStyle}>Siapa yang mengisi?</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              {FILLERS.map(f => <button key={f.value} type="button" onClick={() => setFiller(f.value)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: `1px solid ${filler === f.value ? C.primary : C.border}`, background: filler === f.value ? C.primary : C.surface, color: filler === f.value ? "#fff" : C.text, fontSize: 13, cursor: "pointer" }}>{f.label}</button>)}
            </div>
            {filler && <>
            <label style={labelStyle}>{nameLabel}</label>
            <input value={childName} onChange={e => setChildName(e.target.value)} maxLength={80} placeholder={isPlayer ? "Sesuai kartu identitas" : "Sesuai akta / kartu pelajar"} style={{ ...selectStyle, marginBottom: 12 }} />
            <label style={labelStyle}>Tanggal lahir</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1.4fr", gap: 8, marginBottom: 4 }}>
              <select value={day} onChange={e => setDay(e.target.value)} style={selectStyle}><option value="">Tgl</option>{Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}</select>
              <select value={month} onChange={e => setMonth(e.target.value)} style={selectStyle}><option value="">Bulan</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}</select>
              <select value={year} onChange={e => setYear(e.target.value)} style={selectStyle}><option value="">Tahun</option>{years.map(y => <option key={y} value={String(y)}>{y}</option>)}</select>
            </div>
            <div style={{ fontSize: 11, color: birthDate && !group ? C.danger : C.textMuted, marginBottom: 12, minHeight: 14 }}>{birthDate ? (group ? `Kelompok umur ${group}` : `Program ini untuk ${rangeText}`) : `Program ini untuk ${rangeText}`}</div>
            <label style={labelStyle}>Jenis kelamin</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              {GENDERS.map(g => <button key={g.value} type="button" onClick={() => setGender(g.value)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: `1px solid ${gender === g.value ? C.primary : C.border}`, background: gender === g.value ? C.primary : C.surface, color: gender === g.value ? "#fff" : C.text, fontSize: 13, cursor: "pointer" }}>{g.label}</button>)}
            </div>
            {!isPlayer && <>
              <label style={labelStyle}>Kamu adalah</label>
              <select value={relationship} onChange={e => setRelationship(e.target.value)} style={{ ...selectStyle, marginBottom: 12 }}><option value="">Pilih</option>{RELATIONSHIPS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
            </>}
            {minorPlayer && <>
              <label style={labelStyle}>Nama orang tua / wali</label>
              <input value={guardianName} onChange={e => setGuardianName(e.target.value)} maxLength={80} style={{ ...selectStyle, marginBottom: 12 }} />
            </>}
            {<>
              <label style={labelStyle}>{minorPlayer ? "Nomor WhatsApp orang tua / wali" : "Nomor WhatsApp kamu"}</label>
              <input value={contact} onChange={e => setContact(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="0812xxxxxxx" maxLength={20} style={{ ...selectStyle, marginBottom: 6 }} />
              <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 12 }}>
                {paid ? "Dipakai untuk mengabari lokasi dan jadwal latihan." : minorPlayer ? "Pemain di bawah 18 tahun boleh mendaftar minat sendiri. Pendaftaran berbayar nanti perlu persetujuan orang tua / wali." : "Dipakai akademi untuk mengabari kamu."}
              </div>
            </>}
            </>}
            {paidMinorBlocked && <div style={{ color: C.danger, fontSize: 13, marginBottom: 10 }}>Pendaftaran berbayar untuk pemain di bawah 18 tahun dilakukan oleh orang tua atau wali. Ubah pilihan di atas ke "Orang tua / wali".</div>}
            {program.location_text && <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10 }}><strong style={{ color: C.text }}>Lokasi latihan.</strong> {program.location_text}</div>}
            {terms && <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 6 }}>{terms.title}</div>
              <ul style={{ margin: 0, paddingLeft: 18, listStyle: "disc", fontSize: 12, color: C.textMuted, lineHeight: 1.55 }}>{terms.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 10, fontSize: 13, color: C.text, cursor: "pointer" }}>
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} style={{ marginTop: 3 }} />
                <span>Saya sudah membaca dan setuju dengan syarat pembatalan di atas.</span>
              </label>
            </div>}
            {error && <div style={{ color: C.danger, fontSize: 13, marginBottom: 8 }}>{error}</div>}
            <button disabled={!canSubmit} onClick={submit} style={{ width: "100%", padding: "13px 0", borderRadius: 12, border: "none", background: canSubmit ? C.primary : C.border, color: "#fff", fontSize: 15, fontWeight: 700, cursor: canSubmit ? "pointer" : "not-allowed" }}>
              {busy ? "Memproses..." : !user ? "Lanjut (masuk dulu)" : onRequest ? "Kirim dan chat admin" : selectedAcademy?.interest_only ? "Kirim minat" : program.price > 0 ? `Lanjut bayar Rp ${Number(program.price).toLocaleString("id-ID")}` : "Daftar gratis"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
