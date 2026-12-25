"use client"

import { use } from "react"
import Link from "next/link"
import { TopBar } from "@/components/shared/TopBar"
import { CsThread } from "@/components/cs/CsThread"
import "../../home.css"
import "../../account.css"

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <div className="bk-home">
      <TopBar title="Bantuan" backHref="/bantuan" />
      <div className="ak-page"><div className="bk-wrap"><div className="ak-shell">
        <p className="bk-kicker"><Link href="/bantuan">Pusat Bantuan</Link></p>
        <CsThread id={id} />
      </div></div></div>
    </div>
  )
}
