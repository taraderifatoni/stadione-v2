"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { TopBar } from "@/components/shared/TopBar"
import { ChevronLeft } from "lucide-react"
import { C } from "@/lib/design"
import { firstVisitConfig, visitDates, visitSlots } from "@/lib/first-visit"
import { loginUrl } from "@/lib/auth-redirect"
import { clearDraft, loadDraft, saveDraft } from "@/lib/auth-return"

const field = { width: "100%", padding: "11px 12px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14 } as const
const label = { fontSize: 12, color: C.textMuted, marginBottom: 4, display: "block" } as const

export default function FirstVisitPage() {
  const { venueSlug } = useParams<{ venueSlug: string }>()
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const cfg = firstVisitConfig(venueSlug)
  const [venue, setVenue] = useState<any>(null)
  const [user, setUser] = useState<any>(null)
  const [kind, setKind] = useState("")
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  const [name, setName] = useState("")
  const [wa, setWa] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [doneId, setDoneId] = useState("")

  useEffect(() => {
    supabase.auth.getUser().then(({ data }: any) => setUser(data.user || null))
    supabase.from("venues").select("name, city, address, operating_hours").eq("slug", venueSlug).maybeSingle().then(({ data }: any) => setVenue(data))
  }, [supabase, venueSlug])

  const dates = useMemo(() => visitDates(), [])
  const draftKey = `kunjungan:${venueSlug}`

  // Isian yang dibuat sebelum masuk/daftar dikembalikan (hanya di peramban; dihapus setelah terkirim).
  useEffect(() => {
    const d = loadDraft<{ kind?: string; date?: string; time?: string; name?: string; wa?: string }>(draftKey)
    if (!d) return
    if (d.kind && cfg?.kinds.some((k) => k.value === d.kind)) setKind(d.kind)
    if (d.date && visitDates().some((x) => x.value === d.date)) setDate(d.date)
    if (d.time) setTime(d.time)
    if (d.name) setName(d.name)
    if (d.wa) setWa(d.wa)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey])
  const hours = typeof venue?.operating_hours === "object" ? venue?.operating_hours : null
  const slots = visitSlots(hours?.open, hours?.close)
  const canSubmit = !!kind && !!date && !!time && name.trim().length >= 2 && wa.trim().length >= 9 && !busy

  const back = <ChevronLeft size={20} color={C.text} onClick={() => router.back()} style={{ cursor: "pointer" }} />

  if (!cfg) {
    return <div><TopBar mobileOnly title="Kunjungan pertama" left={back} /><div style={{ padding: 24, textAlign: "center", color: C.textMuted, fontSize: 14 }}>Tempat ini belum menerima permintaan kunjungan pertama.</div></div>
  }

  async function submit() {
    if (!canSubmit) return
    const { data: auth } = await supabase.auth.getUser()
    if (!auth.user) {
      // Masuk baru diminta saat mengirim; isian disimpan dan halaman ini dibuka lagi sesudah masuk atau daftar.
      saveDraft(draftKey, { kind, date, time, name, wa })
      router.push(loginUrl(`/venue/${encodeURIComponent(venueSlug)}/kunjungan`)); return
    }
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/venue/first-visit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueSlug, kind, date, time, name, whatsapp: wa }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setError(j.error || "Permintaan gagal dikirim, coba lagi"); return }
      clearDraft(draftKey); setDoneId(j.conversationId || "ok")
    } catch { setError("Koneksi bermasalah, coba lagi") } finally { setBusy(false) }
  }

  return (
    <div>
      <TopBar mobileOnly title="Booking kunjungan pertama" sub={venue?.name} left={back} />
      <div style={{ padding: "0 16px 24px", maxWidth: 520, margin: "0 auto" }}>
        {doneId ? (
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: 20, marginTop: 12 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: C.text }}>Permintaan terkirim</div>
            <p style={{ fontSize: 14, color: C.textSec, marginTop: 8, lineHeight: 1.5 }}>
              {venue?.name || "Tempatnya"} akan menanggapi permintaanmu, dan hasilnya muncul di Stadione serta lewat notifikasi. Ini masih permintaan yang menunggu konfirmasi, belum jadwal pasti. Pembayaran dilakukan langsung di {venue?.name || "tempatnya"}.
            </p>
            {doneId !== "ok" && <Link href={`/bantuan/${doneId}`} style={{ display: "inline-block", marginTop: 12, color: C.accent, fontSize: 14, fontWeight: 600 }}>Lihat status permintaan</Link>}
          </div>
        ) : (
          <>
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, margin: "8px 0 16px", fontSize: 13, color: C.textSec, lineHeight: 1.5 }}>
              Ini permintaan kunjungan pertama dan menunggu konfirmasi kami. Pembayaran dilakukan langsung di {venue?.name || "tempatnya"}, bukan di Stadione.
              {cfg.womenOnly && <><br /><strong style={{ color: C.text }}>Khusus perempuan.</strong></>}
            </div>

            <label style={label}>Layanan</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              {cfg.kinds.map((k) => (
                <button key={k.value} type="button" onClick={() => setKind(k.value)} style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: `1px solid ${kind === k.value ? C.primary : C.border}`, background: kind === k.value ? C.primary : C.surface, color: kind === k.value ? "#fff" : C.text, fontSize: 14, cursor: "pointer" }}>{k.label}</button>
              ))}
            </div>

            <label style={label}>Tanggal</label>
            <select value={date} onChange={(e) => setDate(e.target.value)} style={{ ...field, marginBottom: 14 }}>
              <option value="">Pilih tanggal</option>
              {dates.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>

            <label style={label}>Jam{hours?.open ? ` (buka ${hours.open} - ${hours.close})` : ""}</label>
            <select value={time} onChange={(e) => setTime(e.target.value)} style={{ ...field, marginBottom: 14 }} disabled={!slots.length}>
              <option value="">{slots.length ? "Pilih jam" : "Jam buka belum tersedia"}</option>
              {slots.map((s) => <option key={s} value={s}>{s} WIB</option>)}
            </select>

            <label style={label}>Nama</label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" style={{ ...field, marginBottom: 14 }} />

            <label style={label}>Nomor WhatsApp</label>
            <input value={wa} onChange={(e) => setWa(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="0812xxxxxxx" maxLength={20} style={{ ...field, marginBottom: 6 }} />
            <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 14 }}>Dipakai untuk konfirmasi kunjungan.{!user && " Kamu diminta masuk saat mengirim; isianmu tetap tersimpan."}</div>

            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 12, color: C.textSec, lineHeight: 1.5 }}>
              Dengan mengirim, nama dan nomor WhatsApp kamu dibagikan ke {venue?.name || "tempatnya"} untuk keperluan kunjungan ini. Hasilnya (dikonfirmasi, usul waktu lain, atau ditolak) kamu lihat di Stadione dan lewat notifikasi.
            </div>
            {error && <div style={{ color: C.danger, fontSize: 13, marginBottom: 8 }}>{error}</div>}
            <button type="button" disabled={!canSubmit} onClick={submit} style={{ width: "100%", padding: "13px 0", borderRadius: 12, border: "none", background: canSubmit ? C.primary : C.border, color: "#fff", fontSize: 15, fontWeight: 700, cursor: canSubmit ? "pointer" : "not-allowed" }}>
              {busy ? "Mengirim..." : "Kirim permintaan"}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
