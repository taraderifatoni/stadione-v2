"use client"

import { use } from "react"
import Link from "next/link"
import { C } from "@/lib/design"
import { CsThread } from "@/components/cs/CsThread"

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <div style={{ color: C.text, maxWidth: 760 }}>
      <p><Link href="/admin/cs" style={{ color: C.textSec }}>← Kotak masuk pelanggan</Link></p>
      <CsThread id={id} staff />
    </div>
  )
}
