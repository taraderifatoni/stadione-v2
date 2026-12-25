"use client"

import { Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CsInbox } from "@/components/cs/CsInbox"

function Content() {
  const sel = useSearchParams().get("c")
  return (
    <div style={{ background: "#101010", borderRadius: 16, margin: "16px auto", maxWidth: 1400, ["--cs-offset" as string]: "400px" }}>
      <p style={{ margin: 0, padding: "16px 24px 0" }}><Link href="/merch/partner" style={{ color: "#C9C8CE" }}>← Halaman mitra</Link></p>
      <CsInbox initialScope="merch" selectedId={sel} title="Bantuan pelanggan"
        hrefFor={(id) => `/merch/partner/bantuan?c=${id}`} homeHref="/merch/partner/bantuan" />
    </div>
  )
}

export default function Page() {
  return <Suspense fallback={null}><Content /></Suspense>
}
