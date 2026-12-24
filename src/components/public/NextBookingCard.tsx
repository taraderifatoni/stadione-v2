"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronRight, Clock } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

type Next = { id: string; booking_date: string; start_time: string; venueName: string | null }

const DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]

function label(date: string, time: string) {
  const d = new Date(`${date}T00:00:00`)
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} \u00b7 ${time.slice(0, 5).replace(":", ".")}`
}

/** Booking berikutnya milik pengguna yang sudah masuk. Tidak tampil bila belum masuk atau tidak ada jadwal. */
export function NextBookingCard() {
  const [next, setNext] = useState<Next | null>(null)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const today = new Date()
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
      const { data: rows } = await supabase
        .from("bookings")
        .select("id,booking_date,start_time,venues(name)")
        .eq("user_id", data.user.id)
        .in("status", ["pending", "confirmed"])
        .gte("booking_date", iso)
        .order("booking_date", { ascending: true })
        .order("start_time", { ascending: true })
        .limit(1)
      const row = (rows as unknown as { id: string; booking_date: string; start_time: string; venues: { name: string } | { name: string }[] | null }[] | null)?.[0]
      if (!row || cancelled) return
      const venue = Array.isArray(row.venues) ? row.venues[0] : row.venues
      setNext({ id: row.id, booking_date: row.booking_date, start_time: row.start_time, venueName: venue?.name ?? null })
    })
    return () => { cancelled = true }
  }, [])

  if (!next) return null
  return (
    <Link href="/my-bookings" className="hm-next">
      <span className="hm-next-ic"><Clock size={22} aria-hidden="true" /></span>
      <span className="hm-next-tx">
        <small>Booking berikutnya</small>
        <strong>{label(next.booking_date, next.start_time)}</strong>
        {next.venueName && <em>{next.venueName}</em>}
      </span>
      <ChevronRight size={22} aria-hidden="true" />
    </Link>
  )
}
