"use client"

import VerifyPrompt from "@/components/shared/VerifyPrompt"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, MapPin, Search, Ticket } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { applyPromo, validatePromo } from "@/lib/booking/promo"
import { loginUrl } from "@/lib/auth-redirect"
import { SPORTS, formatRupiah, type SportKey } from "@/lib/sport-art"

export type BookableVenue = { id: string; name: string; slug: string; city: string | null; sport: SportKey; courtCount: number; minPrice: number | null }
type Court = { id: string; name: string; court_type: string }
type Slot = { start_time: string; price: number | null; available: boolean }

const COURT_LABEL: Record<string, string> = { futsal: "Futsal", basketball: "Basket", badminton: "Badminton" }
const DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}$/

function isoLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
function nextDays(n: number) {
  return Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d })
}
function hhmm(t: string) { return t.slice(0, 5) }
function dot(t: string) { return hhmm(t).replace(":", ".") }
function endOf(start: string, hours: number) { return `${String(parseInt(start.slice(0, 2), 10) + hours).padStart(2, "0")}.00` }
function photoFor(sport: SportKey) { return sport === "futsal" || sport === "soccer" ? "/photos/p0.jpg" : "/photos/p1.jpg" }
function longDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`)
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/** Booking tiga layar: pilih lapangan, pilih jam, bayar. Masuk baru diminta di layar bayar; pilihan ikut di alamat halaman. */
export function BookingFlow({ venues }: { venues: BookableVenue[] }) {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [ready, setReady] = useState(false)
  const [loggedIn, setLoggedIn] = useState(false)
  const [venue, setVenue] = useState<BookableVenue | null>(null)
  const [courts, setCourts] = useState<Court[]>([])
  const [courtId, setCourtId] = useState("")
  const [date, setDate] = useState(isoLocal(new Date()))
  const [hours, setHours] = useState(1)
  const [time, setTime] = useState("")
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [step, setStep] = useState<"pick" | "pay">("pick")
  const [query, setQuery] = useState("")
  const [sport, setSport] = useState<SportKey | "">("")
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const [promoOpen, setPromoOpen] = useState(false)
  const [promoCode, setPromoCode] = useState("")
  const [promoDiscount, setPromoDiscount] = useState(0)
  const [promoError, setPromoError] = useState("")
  const [needVerify, setNeedVerify] = useState(false)

  const wantedTime = useRef("")
  const timeRef = useRef("")
  useEffect(() => { timeRef.current = time }, [time])

  // Muat pilihan dari alamat halaman (juga dipakai setelah kembali dari masuk). Hanya bisa dibaca di browser.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setLoggedIn(!!data.user))
    const qs = new URLSearchParams(window.location.search)
    const slug = qs.get("venue")
    const found = slug ? venues.find((v) => v.slug === slug) : undefined
    if (qs.get("date") && DATE_RE.test(qs.get("date")!) && qs.get("date")! >= isoLocal(new Date())) setDate(qs.get("date")!)
    const h = Number(qs.get("hours"))
    if (h >= 1 && h <= 4) setHours(h)
    const t = qs.get("time") || ""
    if (TIME_RE.test(t)) wantedTime.current = t
    if (found) {
      setVenue(found)
      setCourtId(qs.get("court") || "")
      if (qs.get("step") === "pay") setStep("pay")
    } else if (slug) {
      setMsg("Venue itu belum menerima booking online. Pilih venue lain di bawah.")
    }
    setReady(true)
  }, [supabase, venues, wantedTime])
  /* eslint-enable react-hooks/set-state-in-effect */

  // Daftar lapangan venue terpilih.
  useEffect(() => {
    if (!venue) return
    let cancelled = false
    supabase.from("courts").select("id,name,court_type").eq("venue_id", venue.id).eq("is_active", true).order("name").then(({ data }) => {
      if (cancelled) return
      const list = (data || []) as Court[]
      setCourts(list)
      setCourtId((cur) => (list.some((c) => c.id === cur) ? cur : list[0]?.id || ""))
    })
    return () => { cancelled = true }
  }, [venue, supabase])

  // Jam tersedia: harga dan ketersediaan selalu dari server.
  const loadSlots = useCallback(async (cid: string, d: string, h: number) => {
    setSlots(null)
    const res = await fetch(`/api/booking/availability?courtId=${encodeURIComponent(cid)}&date=${d}&hours=${h}`)
    if (!res.ok) {
      const e = await res.json().catch(() => ({}))
      setMsg(e.error || "Gagal memuat jam")
      setSlots([])
      return
    }
    const { slots: list } = (await res.json()) as { slots: Slot[] }
    setSlots(list)
    // Jam pilihan lama atau dari alamat halaman harus masih kosong; kalau tidak, minta pilih lagi.
    const want = wantedTime.current || timeRef.current
    wantedTime.current = ""
    if (!want) return
    const hit = list.find((s) => hhmm(s.start_time) === want && s.available && s.price)
    if (hit) { setTime(want); return }
    setMsg("Jam yang kamu pilih sudah terisi. Pilih jam lain.")
    setStep("pick")
    setTime("")
  }, [wantedTime])

  useEffect(() => {
    if (!venue || !courtId) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSlots(courtId, date, hours)
  }, [venue, courtId, date, hours, loadSlots])

  // Simpan pilihan di alamat halaman.
  useEffect(() => {
    if (!ready) return
    const p = new URLSearchParams()
    if (venue) {
      p.set("venue", venue.slug)
      if (courtId) p.set("court", courtId)
      p.set("date", date)
      p.set("hours", String(hours))
      if (time) p.set("time", time)
      if (step === "pay" && time) p.set("step", "pay")
    }
    const qs = p.toString()
    window.history.replaceState(null, "", qs ? `/booking?${qs}` : "/booking")
  }, [ready, venue, courtId, date, hours, time, step])

  const chosen = slots?.find((s) => hhmm(s.start_time) === time) || null
  const basePrice = chosen?.price ?? 0
  const total = Math.max(0, basePrice - promoDiscount)
  const court = courts.find((c) => c.id === courtId)

  function resetPick() { setTime(""); setPromoDiscount(0); setPromoError(""); setMsg("") }

  async function tryPromo() {
    if (!venue || !promoCode || !chosen?.price) return
    const result = await validatePromo(venue.id, promoCode, hours)
    if (result.code === "EMAIL_NOT_VERIFIED") { setNeedVerify(true); setPromoError(""); return }
    if (!result.valid || !result.promo) { setPromoError(result.error || "Kode promo tidak valid"); return }
    setNeedVerify(false)
    setPromoDiscount(applyPromo(chosen.price, result.promo).discount)
    setPromoError("")
  }

  async function pay() {
    if (!venue || !court || !chosen) return
    if (!loggedIn) { router.push(loginUrl(window.location.pathname + window.location.search)); return }
    setBusy(true); setMsg("Membuat booking...")
    // Harga dan slot ditentukan server; klien hanya mengirim pilihan.
    const res = await fetch("/api/booking/create", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courtId: court.id, date, startTime: chosen.start_time, hours, promoCode: promoDiscount > 0 ? promoCode : undefined }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.payment_url) {
      setMsg(data.error || "Gagal membuat booking")
      setBusy(false)
      if (res.status === 409) { setStep("pick"); setTime(""); loadSlots(court.id, date, hours) }
      return
    }
    setMsg("Mengalihkan ke halaman pembayaran...")
    window.location.assign(data.payment_url)
  }

  const sports = useMemo(() => [...new Set(venues.map((v) => v.sport))], [venues])
  const filtered = venues.filter((v) => {
    const q = query.toLowerCase().trim()
    return (!sport || v.sport === sport) && (!q || v.name.toLowerCase().includes(q) || (v.city || "").toLowerCase().includes(q))
  })

  function back() {
    setMsg("")
    if (step === "pay") setStep("pick")
    else { setVenue(null); setCourts([]); setCourtId(""); setSlots(null); resetPick() }
  }

  if (!ready) return <div className="bf" aria-busy="true" />

  /* ---------- Belum ada lapangan mitra: tidak ada yang bisa dipilih atau dicari ---------- */
  if (!venue && venues.length === 0) {
    return (
      <div className="bf">
        <div className="bf-body">
          <h1 className="bf-h1">Lapangan pertama segera hadir</h1>
          <p className="bf-empty" role="status" style={{ marginTop: 0 }}>
            Kami sedang menyiapkan lapangan mitra di Stadione. Sambil menunggu, kamu bisa mencoba gym dan akademi yang sudah bergabung. Punya lapangan? Daftarkan gratis dan terima booking online dari pemain di sekitarmu.
          </p>
          <div style={{ display: "grid", gap: 10, maxWidth: 420 }}>
            <Link className="bf-cta bf-cta-wide" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", color: "#fff" }} href="/venues">Lihat gym dan akademi</Link>
            <Link className="bf-cta bf-cta-wide" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", color: "#fff", background: "#2A2A30" }} href="/mitra/venue">Daftarkan lapangan</Link>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- Layar 1: pilih lapangan ---------- */
  if (!venue) {
    return (
      <div className="bf">
        <Steps n={1} />
        <div className="bf-body">
          <h1 className="bf-h1">Pilih lapangan</h1>
          {msg && <p className="bf-note" role="status">{msg}</p>}
          <label className="bf-search">
            <Search size={18} aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama atau kota" aria-label="Cari venue" />
          </label>
          {sports.length > 1 && (
            <div className="bf-chips" role="group" aria-label="Cabang olahraga">
              <button type="button" className={`bf-chip${!sport ? " on" : ""}`} onClick={() => setSport("")}>Semua</button>
              {sports.map((s) => (
                <button key={s} type="button" className={`bf-chip${sport === s ? " on" : ""}`} onClick={() => setSport(s)}>{SPORTS[s].label}</button>
              ))}
            </div>
          )}
          {filtered.length === 0 ? (
            <p className="bf-empty">Belum ada venue yang cocok. Coba kata lain, atau lihat <Link href="/venues">semua venue</Link>.</p>
          ) : (
            <div className="bf-venues">
              {filtered.map((v) => (
                <button key={v.id} type="button" className="bf-vcard" onClick={() => { setVenue(v); resetPick() }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoFor(v.sport)} alt="" loading="lazy" width={768} height={427} />
                  <span className="bf-vtx">
                    <strong>{v.name}</strong>
                    <span>{v.city || "Indonesia"} · {v.courtCount} lapangan{v.minPrice ? ` · ${formatRupiah(v.minPrice)}/jam` : ""}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  /* ---------- Layar 2: pilih jam ---------- */
  if (step === "pick") {
    return (
      <div className="bf">
        <Steps n={2} />
        <div className="bf-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoFor(venue.sport)} alt="" width={768} height={427} />
          <button type="button" className="bf-back" onClick={back} aria-label="Kembali ke daftar venue"><ArrowLeft size={20} /></button>
          <div className="bf-hero-tx"><strong>{venue.name}</strong><span><MapPin size={14} aria-hidden="true" /> {venue.city || "Indonesia"}</span></div>
        </div>
        <div className="bf-body bf-has-bar">
          {msg && <p className="bf-note" role="status">{msg}</p>}
          <div className="bf-chips bf-scroll" role="group" aria-label="Tanggal">
            {nextDays(7).map((d) => {
              const iso = isoLocal(d)
              return <button key={iso} type="button" className={`bf-chip${date === iso ? " on" : ""}`} onClick={() => { setDate(iso); resetPick() }}>{DAYS[d.getDay()]} {d.getDate()}</button>
            })}
          </div>

          {courts.length > 1 && (
            <>
              <h2 className="bf-h2">Lapangan</h2>
              <div className="bf-chips" role="group" aria-label="Lapangan">
                {courts.map((c) => (
                  <button key={c.id} type="button" className={`bf-chip${courtId === c.id ? " on" : ""}`} onClick={() => { setCourtId(c.id); resetPick() }}>
                    {c.name}{COURT_LABEL[c.court_type] ? ` · ${COURT_LABEL[c.court_type]}` : ""}
                  </button>
                ))}
              </div>
            </>
          )}

          <h2 className="bf-h2">Durasi</h2>
          <div className="bf-chips" role="group" aria-label="Durasi">
            {[1, 2, 3, 4].map((h) => (
              <button key={h} type="button" className={`bf-chip${hours === h ? " on" : ""}`} onClick={() => { setHours(h); resetPick() }}>{h} jam</button>
            ))}
          </div>

          <h2 className="bf-h2">Jam tersedia</h2>
          {slots === null ? (
            <p className="bf-empty">Memuat jam...</p>
          ) : slots.length === 0 ? (
            <p className="bf-empty">Tidak ada jam untuk pilihan ini.</p>
          ) : (
            <div className="bf-slots">
              {slots.map((s) => {
                const t = hhmm(s.start_time)
                const ok = s.available && !!s.price
                return (
                  <button key={t} type="button" disabled={!ok} aria-pressed={time === t} className={`bf-slot${time === t ? " on" : ""}`} onClick={() => { setTime(t); setPromoDiscount(0); setPromoError(""); setMsg("") }}>
                    {dot(s.start_time)}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="bf-bar">
          <div className="bf-bar-in">
            <div className="bf-bar-price"><small>{hours} jam</small><strong>{chosen?.price ? formatRupiah(chosen.price) : "Pilih jam"}</strong></div>
            <button type="button" className="bf-cta" disabled={!chosen?.price} onClick={() => setStep("pay")}>Lanjut</button>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- Layar 3: bayar ---------- */
  return (
    <div className="bf">
      <Steps n={3} />
      <div className="bf-body bf-has-bar">
        <button type="button" className="bf-backrow" onClick={back}><ArrowLeft size={18} aria-hidden="true" /> Ringkasan</button>
        {msg && <p className="bf-note" role="status">{msg}</p>}
        <div className="bf-sum">
          <strong>{venue.name} · {court?.name}</strong>
          <span>{longDate(date)} · {time && dot(`${time}:00`)}-{time && endOf(time, hours)}</span>
        </div>

        {promoOpen ? (
          <div className="bf-promo">
            <input value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="Kode promo" aria-label="Kode promo" />
            <button type="button" onClick={tryPromo}>Pakai</button>
          </div>
        ) : (
          <button type="button" className="bf-promo-open" onClick={() => setPromoOpen(true)}><Ticket size={18} aria-hidden="true" /> Punya kode promo? <b>Pakai</b></button>
        )}
        {promoError && <p className="bf-err" role="alert">{promoError}</p>}
        {needVerify && <VerifyPrompt variant="inline" force onVerified={() => { setNeedVerify(false); tryPromo() }} />}

        <div className="bf-lines">
          <div><span>Sewa {hours} jam</span><span>{formatRupiah(basePrice)}</span></div>
          {promoDiscount > 0 && <div><span>Diskon promo</span><span>- {formatRupiah(promoDiscount)}</span></div>}
          <div className="bf-total"><span>Total</span><span>{formatRupiah(total)}</span></div>
        </div>
        <p className="bf-hint">Pilih QRIS, e-wallet, atau transfer bank di langkah pembayaran berikutnya.</p>
      </div>
      <div className="bf-bar">
        <div className="bf-bar-in">
          <button type="button" className="bf-cta bf-cta-wide" disabled={busy || !chosen?.price} onClick={pay}>
            {loggedIn ? `Bayar ${formatRupiah(total)}` : "Masuk dan bayar"}
          </button>
        </div>
        {!loggedIn && <p className="bf-bar-note">Pilihan lapangan dan jam kamu tetap tersimpan.</p>}
      </div>
    </div>
  )
}

function Steps({ n }: { n: 1 | 2 | 3 }) {
  return (
    <div className="bf-steps" role="img" aria-label={`Langkah ${n} dari 3`}>
      {[1, 2, 3].map((i) => <span key={i} className={i <= n ? "on" : ""} />)}
    </div>
  )
}
