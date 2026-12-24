"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { loginHref } from "@/lib/merch/login-redirect"

const PARTNER_PATH = "/merch/partner"

export function MitraDaftarLink({
  className = "m-btn m-btn-primary m-btn-lg",
  children = "Daftar jadi mitra",
}: {
  className?: string
  children?: React.ReactNode
}) {
  const [loggedIn, setLoggedIn] = useState(false)

  useEffect(() => {
    let cancelled = false
    const supabase = createClient()
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!cancelled) setLoggedIn(!!data.user)
      })
      .catch(() => {
        if (!cancelled) setLoggedIn(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const href = loggedIn ? PARTNER_PATH : loginHref(PARTNER_PATH)

  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}
